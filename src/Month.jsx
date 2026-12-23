import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { analyse, driverKey, daysSince, localDate, monthName, niceDate, rs, shiftMonth } from './model'

const Change = ({ a, b, label, money }) => { const d = a - b; return <small>{d === 0 ? 'Same as' : `${money ? rs(Math.abs(d)) : Math.abs(d)} ${d > 0 ? 'more than' : 'fewer than'}`.replace(money ? 'fewer' : '\0', 'less')} {label}</small> }
function Bars({ title, rows, name = (x) => x, onPick }) {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return <section className="box"><h2>{title}</h2>{rows.length ? <ul className="bars">{rows.map(([k, n]) => { const body = <><span>{name(k)}</span><i><u style={{ width: (n / max) * 100 + '%' }} /></i><b>{n}</b></>; return <li key={k}>{onPick ? <button onClick={() => onPick(k)}>{body}</button> : <div>{body}</div>}</li> })}</ul> : <p className="none">Nothing this month.</p>}</section>
}
export default function Month({ data, go }) {
  const thisMonth = localDate().slice(0, 7), [month, setMonth] = useState(thisMonth), [city, setCity] = useState('')
  const a = useMemo(() => analyse(data.incidents, month, city), [data, month, city]), max = Math.max(1, ...a.trend.map((t) => t[1]))
  const open = (f) => go({ page: 'list', month, city, ...f })
  const Repeat = ({ title, rows, name, field }) => <section className="box"><h2>{title}</h2>{rows.length ? <ul className="lines">{rows.slice(0, 6).map(([id, n]) => <li key={id}><button onClick={() => open({ [field]: id })}><span>{name(id)}</span><b>{n} incidents</b></button></li>)}</ul> : <p className="none">No repeats this month.</p>}</section>
  return <>
    <header className="head"><div className="step"><button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Month before"><ChevronLeft /></button><h1>{monthName(month)}</h1><button disabled={month >= thisMonth} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Month after"><ChevronRight /></button></div>
      <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}><option value="">All cities</option>{data.cities.map((c) => <option key={c.name}>{c.name}</option>)}</select></header>
    <section className="hero">
      <button className="count" onClick={() => open({})}><b>{a.now.n}</b><span>{a.now.n === 1 ? 'incident' : 'incidents'}</span><Change a={a.now.n} b={a.prev.n} label={a.prevLabel} /></button>
      <div className="trend" role="img" aria-label={'Incidents per month: ' + a.trend.map(([m, n]) => `${monthName(m)} ${n}`).join(', ')}>{a.trend.map(([m, n]) => <button key={m} tabIndex={-1} title={`${monthName(m)}: ${n}`} className={m === month ? 'on' : ''} onClick={() => setMonth(m)} disabled={m > thisMonth}><em>{n}</em><i style={{ height: (n / max) * 100 + '%' }} /><span>{monthName(m, { month: 'short' })}</span></button>)}</div>
    </section>
    <dl className="facts">
      <div><dt>Damage cost</dt><dd>{rs(a.now.damage)}</dd><small>Known for {a.now.known} of {a.now.n}</small></div>
      <div><dt>Recovered</dt><dd>{rs(a.now.recovery)}</dd><small>{a.now.rate == null ? 'No damage costs yet' : `${Math.round(a.now.rate * 100)}% of the known damage`}</small></div>
      <div><dt>Still open</dt><dd>{a.now.open}</dd><small>From this month</small></div>
      <div><dt>People injured</dt><dd>{a.now.injuries}</dd><Change a={a.now.injuries} b={a.prev.injuries} label={a.prevLabel} /></div>
    </dl>
    <div className="grid">
      {!city && <Bars title="By city" rows={a.cities} onPick={(c) => open({ city: c })} />}
      <Bars title="What happened" rows={a.types} onPick={(type) => open({ type })} />
      <Bars title="Time of day" rows={a.hours} />
      <Bars title="Routes with the most" rows={a.routes} name={(id) => { const r = data.routes.find((x) => x.id === id); return r ? `${city ? '' : r.city + ', '}${r.code}` : 'Unknown' }} onPick={(route_id) => open({ route_id })} />
      <Bars title="Root cause" rows={a.causes} />
      <section className="box"><h2>Missing details</h2>{a.gaps.length ? <ul className="lines">{a.gaps.map(([l, n]) => <li key={l}><div><span>{l}</span><b>{n}</b></div></li>)}</ul> : <p className="none">Every record is complete.</p>}</section>
      <Repeat title="Drivers in more than one" rows={a.drivers} name={(key) => { const i = a.list.find((x) => driverKey(x) === key); return `${i.driver_name} (${i.driver_code || 'no ID'})` }} field="driver" />
      <Repeat title="Buses in more than one" rows={a.vehicles} name={(n) => n} field="bus" />
      <section className="box"><h2>Open for more than 15 days</h2>{a.overdue.length ? <ul className="lines">{a.overdue.slice(0, 8).map((i) => <li key={i.id}><button onClick={() => go({ page: 'incident', id: i.id })}><span>{i.ref}, {i.city}</span><b>{daysSince(i.incident_date)} days</b></button></li>)}</ul> : <p className="none">Nothing is waiting that long.</p>}{a.overdue.length > 8 && <button className="link" onClick={() => go({ page: 'list', status: 'open', city })}>See all open incidents</button>}<p className="hint">All months, counted to {niceDate(localDate())}.</p></section>
    </div>
    <p className="hint">Cancelled incidents are left out of every number. A driver listed here was present, not necessarily at fault.</p>
  </>
}
