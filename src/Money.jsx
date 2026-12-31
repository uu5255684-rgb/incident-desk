import { useMemo, useState } from 'react'
import { Download, Image as Picture } from 'lucide-react'
import { moneyExcel } from './excel'
import { moneyPicture } from './picture'
import { config, driverKey, localDate, monthName, rs, squash, sumOf, cost } from './model'
import { Rows } from './List.jsx'

const HEADS = ['Incidents', 'Damage cost', 'Recovery', 'Penalty']
const line = (name, l) => ({ name, n: l.length, damage: l.some((i) => i.actual_cost != null) ? sumOf(l, 'actual_cost') : null, recovery: sumOf(l, 'recovery'), penalty: sumOf(l, 'penalty') })
const group = (list, key, name) => { const m = new Map(); for (const i of list) { const k = key(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i) } return [...m].map(([k, l]) => ({ key: k, ...line(name(k, l), l) })) }
const byMoney = (a, b) => b.recovery - a.recovery || b.penalty - a.penalty || b.n - a.n || a.name.localeCompare(b.name)

function Table({ title, rows, total, first }) {
  const top = { recovery: Math.max(1, ...rows.map((r) => r.recovery)), penalty: Math.max(1, ...rows.map((r) => r.penalty)) }
  const money = (r, k) => <td><span>{rs(r[k])}</span><i><u style={{ width: (r[k] / top[k]) * 100 + '%' }} /></i></td>
  return <section className="box money"><h2>{title}</h2><div className="scroll" tabIndex={0} role="group" aria-label={title}><table><thead><tr><th>{first}</th>{HEADS.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.key}><th scope="row">{r.name}</th><td>{r.n}</td><td>{cost(r.damage)}</td>{money(r, 'recovery')}{money(r, 'penalty')}</tr>)}</tbody>
    {rows.length > 1 && <tfoot><tr><th scope="row">Total</th><td>{total.n}</td><td>{cost(total.damage)}</td><td>{rs(total.recovery)}</td><td>{rs(total.penalty)}</td></tr></tfoot>}</table></div></section>
}
let last = null // the same choices are there after opening an incident
export default function Money({ data, go, setNote }) {
  const now = localDate().slice(0, 7), [f, setF] = useState(last || { period: now, cities: [], q: '' }), [all, setAll] = useState(false), [busy, setBusy] = useState('')
  const set = (x) => { last = { ...f, ...x }; setF(last); setAll(false) }
  const months = useMemo(() => [...new Set([now, ...data.incidents.map((i) => i.incident_date.slice(0, 7))])].sort().reverse(), [data, now]), years = [...new Set(months.map((m) => m.slice(0, 4)))]
  const cities = useMemo(() => [...new Set([...data.cities.map((c) => c.name), ...data.incidents.map((i) => i.city)])], [data])
  const drivers = useMemo(() => [...new Set(data.incidents.map((i) => i.driver_name))].sort(), [data])
  const list = useMemo(() => {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean), whole = squash(f.q)
    return data.incidents.filter((i) => i.status !== 'Cancelled' && i.incident_date.startsWith(f.period) && (!f.cities.length || f.cities.includes(i.city)) && (!whole || words.every((w) => i.driver_name.toLowerCase().includes(w)) || squash(i.driver_code).includes(whole)))
      .sort((a, b) => (b.incident_date + b.incident_time).localeCompare(a.incident_date + a.incident_time))
  }, [data, f])
  const total = line('Total', list), pending = list.filter((i) => i.actual_cost == null).length, long = f.period.length < 7
  const tables = [
    { title: 'By city', first: 'City', rows: group(list, (i) => i.city, (k) => k).sort(byMoney) },
    ...(long ? [{ title: 'By month', first: 'Month', rows: group(list, (i) => i.incident_date.slice(0, 7), (k) => monthName(k)).sort((a, b) => a.key.localeCompare(b.key)) }] : []),
    { title: 'By driver', first: 'Driver', people: true, rows: group(list, driverKey, (k, l) => l[0].driver_name + (l[0].driver_code && `, ${l[0].driver_code}`)).sort(byMoney) },
  ]
  const when = !f.period ? 'All months' : long ? `Year ${f.period}` : monthName(f.period), what = [when, f.cities.length ? f.cities.join(', ') : 'All cities', f.q.trim() && `Driver search: ${f.q.trim()}`].filter(Boolean)
  const report = { title: 'Recoveries and penalties', what, org: `${config.organisation}, ${config.region}`, heads: HEADS, tables, total, pending, list, file: ['recoveries', f.period || 'all', ...(f.cities.length === 1 ? [f.cities[0].replace(/ /g, '-')] : f.cities.length ? ['some-cities'] : []), f.q.trim() && 'driver'].filter(Boolean).join('-') }
  const make = (kind, work, done) => async () => { if (busy) return; setBusy(kind); try { await work(report); setNote(done) } catch (e) { setNote('This could not be made: ' + e.message) } setBusy('') }
  const shown = all ? tables[tables.length - 1].rows : tables[tables.length - 1].rows.slice(0, 15), paid = list.filter((i) => Number(i.recovery) || Number(i.penalty))
  return <>
    <header className="head"><h1>Recoveries</h1><div className="row"><button className="btn" disabled={!list.length} onClick={make('x', moneyExcel, 'Excel downloaded')}><Download size={18} />{busy === 'x' ? 'Making…' : 'Download Excel'}</button><button className="btn" disabled={!list.length} onClick={make('p', moneyPicture, 'Picture downloaded')}><Picture size={18} />{busy === 'p' ? 'Making…' : 'Download picture'}</button></div></header>
    <div className="moneybar"><select aria-label="Month" value={f.period} onChange={(e) => set({ period: e.target.value })}><optgroup label="One month">{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</optgroup><optgroup label="Month by month">{years.map((y) => <option key={y} value={y}>Year {y}</option>)}<option value="">All months</option></optgroup></select>
      <input type="search" aria-label="Driver" list="money-drivers" autoComplete="off" placeholder="Driver name or driver ID" value={f.q} onChange={(e) => set({ q: e.target.value })} /><datalist id="money-drivers">{drivers.map((d) => <option key={d} value={d} />)}</datalist></div>
    <div className="tabs" role="group" aria-label="Cities"><button aria-pressed={!f.cities.length} onClick={() => set({ cities: [] })}>All cities</button>{cities.map((c) => { const on = f.cities.includes(c); return <button key={c} aria-pressed={on} onClick={() => set({ cities: on ? f.cities.filter((x) => x !== c) : [...f.cities, c] })}>{c}</button> })}</div>
    <dl className="facts"><div><dt>Recovery</dt><dd>{rs(total.recovery)}</dd></div><div><dt>Penalty</dt><dd>{rs(total.penalty)}</dd></div><div><dt>Damage cost</dt><dd>{cost(total.damage)}</dd>{pending > 0 && <small>Pending for {pending} of {total.n}</small>}</div><div><dt>Incidents</dt><dd>{total.n}</dd></div></dl>
    {list.length ? <>{tables.map((t) => <Table key={t.title} {...t} rows={t.people ? shown : t.rows} total={total} />)}
      {shown.length < tables[tables.length - 1].rows.length && <button className="btn" onClick={() => setAll(true)}>Show all {tables[tables.length - 1].rows.length} drivers</button>}
      <section className="dayrows"><h2>Incidents with a recovery or penalty</h2>{paid.length ? <Rows list={paid.slice(0, 50)} go={go} setNote={setNote} /> : <p className="none">None yet. Open an incident and press Update to enter its recovery or penalty.</p>}{paid.length > 50 && <p className="hint">The latest 50 of {paid.length}. The Excel file has all of them.</p>}</section></>
      : <p className="none">No incidents for {what.join(', ')}.</p>}
    <p className="hint">Amounts are counted in the month the incident happened, not the month the money was received. Cancelled incidents are left out.</p>
  </>
}
