import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { analyse, calendar, can, driverKey, daysSince, localDate, longDate, monthName, niceDate, rs, shiftDay, shiftMonth } from './model'
import { Rows } from './List.jsx'
import ExcelButton from './ExcelButton.jsx'

const Change = ({ a, b, label }) => (a || b ? <small>{a === b ? 'Same as' : `${Math.abs(a - b)} ${a > b ? 'more' : 'fewer'} than`} {label}</small> : null)
function Bars({ title, rows, name = (x) => x, onPick }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return <section className="box"><h2>{title}</h2>{rows.some((r) => r[1]) ? <ul className="bars">{rows.map(([k, n]) => { const body = <><span>{name(k)}</span><i><u style={{ width: (n / max) * 100 + '%' }} /></i><b>{n}</b></>; return <li key={k}>{onPick ? <button onClick={() => onPick(k)}>{body}</button> : <div>{body}</div>}</li> })}</ul> : <p className="none">Nothing to show.</p>}</section>
}
function Calendar({ month, day, counts, setDay }) {
  const today = localDate(), map = new Map(counts), max = Math.max(1, ...map.values())
  const move = (e) => { const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], b = n && e.currentTarget.querySelector(`[data-day="${shiftDay(e.target.dataset.day, n)}"]:enabled`); if (n && e.target.dataset.day) { e.preventDefault(); b?.focus() } }
  return <div className="cal" role="group" aria-label={`Days of ${monthName(month)}`} onKeyDown={move}>
    {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
    {calendar(month).map((d, i) => { if (!d) return <i key={i} />; const n = map.get(d) || 0; return <button key={d} data-day={d} disabled={d > today} aria-pressed={d === day} aria-label={`${longDate(d)}, ${n} ${n === 1 ? 'incident' : 'incidents'}`} className={(n ? 'has' : '') + (d === today ? ' today' : '')} style={{ '--n': n / max }} onClick={() => setDay(d === day ? null : d)}><em>{Number(d.slice(8))}</em>{n > 0 && <b>{n}</b>}</button> })}
  </div>
}
let last = null // come back to the same day after opening or adding an incident
export default function Month({ user, data, go, setNote }) {
  const today = localDate(), [month, setMonth] = useState(last?.month || today.slice(0, 7)), [day, setDay] = useState(last?.day || null), [city, setCity] = useState(last?.city || '')
  useEffect(() => { last = { month, day, city } }, [month, day, city])
  const period = day || month, a = useMemo(() => analyse(data.incidents, period, city), [data, period, city]), when = day ? 'this day' : 'this month'
  const open = (f) => go({ page: 'list', city, ...(day ? { day } : { month }), ...f })
  const step = (n) => { if (day) { const d = shiftDay(day, n); setDay(d); setMonth(d.slice(0, 7)) } else setMonth(shiftMonth(month, n)) }
  const Repeat = ({ title, rows, name, field }) => <section className="box"><h2>{title}</h2>{rows.length ? <ul className="lines">{rows.slice(0, 6).map(([id, n]) => <li key={id}><button onClick={() => open({ [field]: id })}><span>{name(id)}</span><b>{n} incidents</b></button></li>)}</ul> : <p className="none">No repeats {when}.</p>}</section>
  const list = useMemo(() => data.incidents.filter((i) => i.incident_date === day && (!city || i.city === city)).sort((x, y) => x.incident_time.localeCompare(y.incident_time)), [data, day, city])
  const inPeriod = useMemo(() => data.incidents.filter((i) => i.incident_date.startsWith(period) && (!city || i.city === city)), [data, period, city])
  return <>
    <header className="head"><div className="step"><button onClick={() => step(-1)} aria-label={day ? 'Day before' : 'Month before'}><ChevronLeft /></button><h1>{day ? longDate(day) : monthName(month)}</h1><button disabled={day ? day >= today : month >= today.slice(0, 7)} onClick={() => step(1)} aria-label={day ? 'Day after' : 'Month after'}><ChevronRight /></button></div>
      <div className="row">{day && <button className="btn" onClick={() => setDay(null)}>Whole month</button>}<select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{data.cities.map((c) => <option key={c.name}>{c.name}</option>)}</select><ExcelButton list={inPeriod} period={{ by: day ? 'day' : 'month', month, name: [day ? niceDate(day) : monthName(month), city].filter(Boolean).join(', '), file: ['incidents', period, city.replace(/ /g, '-')].filter(Boolean).join('-') }} setNote={setNote} /></div></header>
    <section className="hero">
      <div className="count"><button onClick={() => open({})} disabled={!a.now.n}><b>{a.now.n}</b><span>{a.now.n === 1 ? 'incident' : 'incidents'} {when}</span><Change a={a.now.n} b={a.prev.n} label={a.prevLabel} /></button>
        <p>{day ? 'Click the same day again to go back to the month.' : 'Click a day to see only that day.'}</p>{can.add(user) && <button className="btn" onClick={() => go({ page: 'incident', id: null, date: day || undefined })}><Plus size={18} />{day ? 'Add to this day' : 'Report incident'}</button>}</div>
      <Calendar month={month} day={day} counts={a.byDay} setDay={setDay} />
    </section>
    {day && <section className="dayrows"><h2>Incidents on {niceDate(day)}</h2>{list.length ? <Rows list={list} go={go} setNote={setNote} /> : <p className="none">Nothing was reported on this day.</p>}</section>}
    <dl className="facts">
      <div><dt>Damage cost</dt><dd>{rs(a.now.damage)}</dd><small>{a.now.n ? `Known for ${a.now.known} of ${a.now.n}` : 'No incidents'}</small></div>
      <div><dt>Recovered</dt><dd>{rs(a.now.recovery)}</dd><small>{a.now.rate == null ? 'No damage costs yet' : `${Math.round(a.now.rate * 100)}% of the known damage`}</small></div>
      <div><dt>Still open</dt><dd>{a.now.open}</dd><small>From {when}</small></div>
      <div><dt>People injured</dt><dd>{a.now.injuries}</dd><Change a={a.now.injuries} b={a.prev.injuries} label={a.prevLabel} /></div>
    </dl>
    <div className="grid">
      {!city && <Bars title="By city" rows={a.cities} onPick={(c) => open({ city: c })} />}
      <Bars title="What happened" rows={a.types} onPick={(type) => open({ type })} />
      <Bars title="Time of day" rows={a.hours} />
      <Bars title="Routes with the most" rows={a.routes} onPick={(route) => open({ route })} />
      <Bars title="Root cause" rows={a.causes} />
      <section className="box"><h2>Missing details</h2>{a.gaps.length ? <ul className="lines">{a.gaps.map(([l, n]) => <li key={l}><div><span>{l}</span><b>{n}</b></div></li>)}</ul> : <p className="none">{a.now.n ? 'Every record is complete.' : 'Nothing to check.'}</p>}</section>
      <Repeat title="Drivers in more than one" rows={a.drivers} name={(key) => { const i = a.list.find((x) => driverKey(x) === key); return `${i.driver_name} (${i.driver_code || 'no ID'})` }} field="driver" />
      <Repeat title="Buses in more than one" rows={a.vehicles} name={(n) => n} field="bus" />
      <section className="box"><h2>Open for more than 15 days</h2>{a.overdue.length ? <ul className="lines">{a.overdue.slice(0, 8).map((i) => <li key={i.id}><button onClick={() => go({ page: 'incident', id: i.id })}><span>{i.ref}, {i.city}</span><b>{daysSince(i.incident_date)} days</b></button></li>)}</ul> : <p className="none">Nothing is waiting that long.</p>}{a.overdue.length > 8 && <button className="link" onClick={() => go({ page: 'list', status: 'open', city })}>See all open incidents</button>}<p className="hint">All months, counted to {niceDate(today)}.</p></section>
      <Bars title="Last 12 months" rows={a.trend} name={(m) => monthName(m, { month: 'short', year: 'numeric' })} onPick={(m) => { setMonth(m); setDay(null); scrollTo(0, 0) }} />
    </div>
    <p className="hint">Cancelled incidents are left out of every number. A driver listed here was present, not necessarily at fault.</p>
  </>
}
