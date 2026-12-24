import { useMemo, useState } from 'react'
import { Download, X } from 'lucide-react'
import { driverKey, isOpen, monthName, niceDate, STATUSES } from './model'

const COLS = [['Incident', 'ref', 17], ['Date', 'incident_date', 12], ['Time', 'incident_time', 8], ['City', 'city', 14], ['Route', 'route', 20], ['Driver', 'driver_name', 22], ['Driver ID', 'driver_code', 13], ['F.C name', 'fc_name', 20], ['F.C ID', 'fc_code', 12], ['Bus', 'vehicle_no', 12], ['Location', 'location', 26], ['Type', 'type', 18], ['Severity', 'severity', 11], ['Injured', 'injuries', 9], ['Third party', 'third_party', 14], ['Police', 'police', 8], ['Police report', 'police_ref', 14], ['Description', 'description', 50], ['Remarks', 'remarks', 40], ['Estimated damage cost', 'estimated_cost', 22], ['Damage cost', 'actual_cost', 13], ['Recovery', 'recovery', 12], ['Penalty', 'penalty', 11], ['Driver guilty', 'driver_guilty', 13], ['Root cause', 'root_cause', 16], ['Action taken', 'action_taken', 40], ['Status', 'status', 13]]
export function Rows({ list, go }) {
  return <ul className="rows">{list.map((i) => <li key={i.id}><button onClick={() => go({ page: 'incident', id: i.id })}>
      <span className="ref"><b>{i.ref}</b><small>{niceDate(i.incident_date)}, {i.incident_time.slice(0, 5)}</small></span><span><b>{i.type}, {i.severity.toLowerCase()}</b><small>{i.location}, {i.city}</small></span><span><b>{i.vehicle_no}</b><small>{i.driver_name}{i.driver_code && `, ${i.driver_code}`}</small></span><span className={'st ' + i.status}>{i.status}</span></button></li>)}</ul>
}
export default function List({ data, go, start }) {
  const [q, setQ] = useState(''), [f, setF] = useState({ month: '', city: '', status: '', ...start }), [show, setShow] = useState(100), [msg, setMsg] = useState('')
  const set = (k, v) => { setF({ ...f, [k]: v, ...(k === 'month' ? { day: undefined } : {}) }); setShow(100) }
  const months = useMemo(() => [...new Set([...data.incidents.map((i) => i.incident_date.slice(0, 7)), ...(f.month ? [f.month] : [])])].sort().reverse(), [data, f.month])
  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return data.incidents.filter((i) => (!f.month || i.incident_date.startsWith(f.month)) && (!f.day || i.incident_date === f.day) && (!f.city || i.city === f.city) && (!f.status || (f.status === 'open' ? isOpen(i) : i.status === f.status)) && (!f.type || i.type === f.type) && (!f.route || `${i.city}, ${i.route}` === f.route) && (!f.driver || driverKey(i) === f.driver) && (!f.bus || i.vehicle_no === f.bus) &&
      (!words.length || ((t) => words.every((w) => t.includes(w)))([i.ref, i.city, i.location, i.type, i.description, i.remarks, i.driver_name, i.driver_code, i.fc_name, i.fc_code, i.vehicle_no, i.route].join(' ').toLowerCase())))
      .sort((a, b) => (b.incident_date + b.incident_time).localeCompare(a.incident_date + a.incident_time))
  }, [data, q, f])
  const extra = (f.day && niceDate(f.day)) || f.type || f.route || f.driver || f.bus
  async function excel() {
    try {
      const { default: write } = await import('write-excel-file/browser')
      const cell = (i, k) => { const v = i[k]; if (k === 'incident_date') return { value: new Date(v + 'T00:00:00Z'), type: Date, format: 'dd-mm-yyyy' }; if (k === 'police') return { value: v ? 'Yes' : 'No' }; return v === '' || v == null ? null : { value: typeof v === 'string' && k === 'incident_time' ? v.slice(0, 5) : v } }
      await write([COLS.map(([value]) => ({ value, fontWeight: 'bold' })), ...rows.map((i) => COLS.map(([, k]) => cell(i, k)))], { columns: COLS.map((c) => ({ width: c[2] })), stickyRowsCount: 1, sheet: 'Incidents' }).toFile(`incidents-${f.day || f.month || 'all'}${f.city ? '-' + f.city.replace(/ /g, '-') : ''}.xlsx`)
      setMsg('')
    } catch (e) { setMsg('The Excel file could not be made: ' + e.message) }
  }
  return <>
    <header className="head"><h1>{rows.length} {rows.length === 1 ? 'incident' : 'incidents'}</h1><button className="btn" onClick={excel} disabled={!rows.length}><Download size={18} />Download Excel</button></header>
    {msg && <p className="bad" role="alert">{msg}</p>}
    <div className="filters"><input type="search" placeholder="Search driver, bus, ID or place" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setShow(100) }} />
      <select aria-label="Month" value={f.month} onChange={(e) => set('month', e.target.value)}><option value="">All months</option>{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select>
      <select aria-label="City" value={f.city} onChange={(e) => set('city', e.target.value)}><option value="">All cities</option>{data.cities.map((c) => <option key={c.name}>{c.name}</option>)}</select>
      <select aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option><option value="open">All open</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      {extra && <button className="btn" onClick={() => setF({ month: f.month, city: f.city, status: f.status })}>{extra}<X size={16} aria-label="Remove filter" /></button>}</div>
    {rows.length ? <Rows list={rows.slice(0, show)} go={go} /> : <p className="none">{data.incidents.length ? 'No incidents match. Try another month or clear the search.' : 'Nothing has been reported yet.'}</p>}
    {rows.length > show && <button className="btn" onClick={() => setShow(show + 100)}>Show 100 more</button>}
  </>
}
