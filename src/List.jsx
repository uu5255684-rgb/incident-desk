import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import ExcelButton from './ExcelButton.jsx'
import { driverKey, isOpen, localDate, monthName, niceDate, STATUSES, weekName, weeksOf } from './model'

export function Rows({ list, go, setNote }) {
  return <ul className="rows">{list.map((i) => <li key={i.id}><button className="open" onClick={() => go({ page: 'incident', id: i.id })}>
      <span className="ref"><b>{i.ref}</b><small>{niceDate(i.incident_date)}, {i.incident_time.slice(0, 5)}</small></span><span><b>{i.type}, {i.severity.toLowerCase()}</b><small>{i.location}, {i.city}</small></span><span><b>{i.vehicle_no}</b><small>{i.driver_name}{i.driver_code && `, ${i.driver_code}`}</small></span><span className={'st ' + i.status}>{i.status}</span></button><ExcelButton one={i} short setNote={setNote} /></li>)}</ul>
}
const BY = [['none', 'All'], ['month', 'Monthly'], ['week', 'Weekly'], ['day', 'Daily']]
const squash = (t) => String(t || '').toLowerCase().replace(/[\s-]+/g, '')
export default function List({ data, go, start, setNote }) {
  const today = localDate()
  const [q, setQ] = useState(''), [show, setShow] = useState(100), [f, setF] = useState({ city: '', status: '', ...start })
  const [by, setBy] = useState(start.day ? 'day' : start.month ? 'month' : 'none'), [day, setDay] = useState(start.day || today), [month, setMonth] = useState(start.month || (start.day || today).slice(0, 7)), [week, setWeek] = useState(0)
  const set = (k, v) => { setF({ ...f, [k]: v }); setShow(100) }
  const months = useMemo(() => [...new Set([today.slice(0, 7), month, ...data.incidents.map((i) => i.incident_date.slice(0, 7))])].sort().reverse(), [data, month, today])
  const weeks = weeksOf(month).filter((w) => w[0] <= today), wk = Math.min(week, weeks.length - 1)
  const weekWith = (m, d) => { const n = weeksOf(m).findIndex((w) => d >= w[0] && d <= w[1]); return n < 0 ? 0 : n }
  // moving between daily, weekly and monthly stays around the same dates
  const pickBy = (b) => { if (by === 'day' && b !== 'none') setMonth(day.slice(0, 7)); if (b === 'week' && by !== 'week') { const m = by === 'day' ? day.slice(0, 7) : month; setWeek(weekWith(m, by === 'day' ? day : today)) } if (b === 'day' && by === 'week') setDay(weeks[wk][0]); setBy(b); setShow(100) }
  const [from, to] = by === 'day' ? [day, day] : by === 'week' ? weeks[wk] : by === 'month' ? [month + '-01', month + '-31'] : ['', '9']
  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), whole = squash(q)
    return data.incidents.filter((i) => (!f.city || i.city === f.city) && (!f.status || (f.status === 'open' ? isOpen(i) : i.status === f.status)) && (!f.type || i.type === f.type) && (!f.route || `${i.city}, ${i.route}` === f.route) && (!f.driver || driverKey(i) === f.driver) && (!f.bus || i.vehicle_no === f.bus) &&
      (!words.length || ((t) => words.every((w) => t.join(' ').toLowerCase().includes(w)) || t.some((x) => squash(x).includes(whole)))([i.ref, i.driver_name, i.driver_code, i.fc_name, i.fc_code, i.vehicle_no, i.city, i.location, i.route, i.type, i.description, i.remarks].map((x) => x || ''))))
      .sort((a, b) => (b.incident_date + b.incident_time).localeCompare(a.incident_date + a.incident_time))
  }, [data, q, f])
  const rows = useMemo(() => found.filter((i) => i.incident_date >= from && i.incident_date <= to), [found, from, to]), outside = q.trim() ? found.length - rows.length : 0
  const extra = f.type || f.route || (f.driver && ((i) => i ? `${i.driver_name}${i.driver_code && ', ' + i.driver_code}` : f.driver)(data.incidents.find((i) => driverKey(i) === f.driver))) || f.bus
  const when = by === 'day' ? niceDate(day) : by === 'week' ? `${weekName(weeks[wk], wk)} ${month.slice(0, 4)}` : by === 'month' ? monthName(month) : 'all dates'
  const only = [f.city, f.status === 'open' ? 'open only' : f.status, extra, q.trim() && `search "${q.trim()}"`].filter(Boolean)
  const period = { by, month, name: [when, ...only].join(', '), file: ['incidents', by === 'day' ? day : by === 'week' ? `${month}-week-${wk + 1}` : by === 'month' ? month : 'all', f.city.replace(/ /g, '-'), (f.status || extra || q.trim()) && 'filtered'].filter(Boolean).join('-') }
  return <>
    <header className="head"><h1>{rows.length} {rows.length === 1 ? 'incident' : 'incidents'}</h1><ExcelButton list={rows} period={period} setNote={setNote} /></header>
    <div className="period"><div className="tabs" role="group" aria-label="Show by">{BY.map(([k, l]) => <button key={k} aria-pressed={by === k} onClick={() => pickBy(k)}>{l}</button>)}</div>
      {(by === 'month' || by === 'week') && <select aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setWeek(weekWith(e.target.value, today)); setShow(100) }}>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>}
      {by === 'week' && <select aria-label="Week" value={wk} onChange={(e) => { setWeek(+e.target.value); setShow(100) }}>{weeks.map((w, n) => <option key={n} value={n}>{weekName(w, n)}</option>)}</select>}
      {by === 'day' && <input type="date" aria-label="Day" max={today} value={day} onChange={(e) => { if (e.target.value && e.target.value <= today) { setDay(e.target.value); setShow(100) } }} />}</div>
    <div className="filters"><input type="search" placeholder="Search driver name, driver ID, F.C, bus or place" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setShow(100) }} />
      <select aria-label="City" value={f.city} onChange={(e) => set('city', e.target.value)}><option value="">All cities</option>{data.cities.map((c) => <option key={c.name}>{c.name}</option>)}</select>
      <select aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option><option value="open">All open</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      {extra && <button className="btn" onClick={() => setF({ city: f.city, status: f.status })}>{extra}<X size={16} aria-label="Remove filter" /></button>}</div>
    {rows.length ? <Rows list={rows.slice(0, show)} go={go} setNote={setNote} /> : <p className="none">{data.incidents.length ? `No incidents match for ${when}.` : 'Nothing has been reported yet.'}</p>}
    {outside > 0 && <p className="none">{outside} more on other dates. <button className="link" onClick={() => pickBy('none')}>Show all dates</button></p>}
    {rows.length > show && <button className="btn" onClick={() => setShow(show + 100)}>Show 100 more</button>}
  </>
}
