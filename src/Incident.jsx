import { cloneElement, useEffect, useId, useMemo, useState } from 'react'
import { ArrowLeft, Camera, X } from 'lucide-react'
import { api } from './api'
import { can, CAUSES, localDate, niceDate, problems, rs, SEVERITIES, STATUSES, TYPES } from './model'

const LABEL = { incident_date: 'Date', incident_time: 'Time', city: 'City', route_id: 'Route', driver_id: 'Driver', vehicle_id: 'Bus', location: 'Location', type: 'Type', severity: 'Severity', injuries: 'People injured', third_party: 'Third party', police: 'Police called', police_ref: 'Police report', description: 'Description', estimated_cost: 'Estimated cost', actual_cost: 'Actual cost', recovery: 'Recovery', penalty: 'Penalty', driver_guilty: 'Driver guilty', root_cause: 'Root cause', action_taken: 'Action taken', status: 'Status' }
function F({ k, label, ur, err, hint, wide, children }) {
  const id = useId()
  return <div className={'f' + (wide ? ' wide' : '') + (err ? ' err' : '')} data-field={k}><label htmlFor={id}><span>{label}</span>{ur && <i lang="ur" dir="rtl">{ur}</i>}</label>{cloneElement(children, { id, 'aria-invalid': !!err || undefined, 'aria-describedby': err || hint ? id + 'h' : undefined })}{(err || hint) && <small id={id + 'h'}>{err || hint}</small>}</div>
}
export default function Incident({ user, data, look, go, id, saved, setDirty }) {
  const rec = id && data.incidents.find((i) => i.id === id), editable = rec ? can.edit(user, rec) : can.add(user), judge = can.judge(user)
  const [edit, setEdit] = useState(!rec), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [errs, setErrs] = useState({}), [files, setFiles] = useState([]), [photos, setPhotos] = useState([]), [history, setHistory] = useState([])
  const blank = () => ({ incident_date: localDate(), incident_time: '', city: user.role === 'supervisor' ? user.city || '' : '', route_id: '', driver_id: '', vehicle_id: '', location: '', type: '', severity: '', injuries: 0, third_party: '', police: false, police_ref: '', description: '', estimated_cost: '', actual_cost: '', recovery: '', penalty: '', driver_guilty: 'Pending', root_cause: '', action_taken: '', status: 'Reported' })
  const fresh = () => (rec ? { ...rec, incident_time: rec.incident_time.slice(0, 5) } : blank()), [f, setF] = useState(fresh)
  useEffect(() => { if (!edit) setF(fresh()) }, [rec]) // eslint-disable-line
  useEffect(() => { if (!rec) return; let on = true; Promise.all([api.photos(rec.id), api.history(rec.id)]).then(([p, h]) => { if (on) { setPhotos(p); setHistory(h) } }).catch((e) => on && setMsg(e.message)); return () => { on = false } }, [rec])
  const previews = useMemo(() => files.map((x) => URL.createObjectURL(x)), [files])
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews])
  const put = (k, v) => { setF((o) => ({ ...o, [k]: v, ...(k === 'city' ? { route_id: '', driver_id: '', vehicle_id: '' } : {}) })); setErrs((e) => ({ ...e, [k]: undefined })); setDirty(true) }
  const inp = (k, p = {}) => <input value={f[k] ?? ''} onChange={(e) => put(k, e.target.value)} {...p} />
  const sel = (k, opts, first) => <select value={f[k] ?? ''} onChange={(e) => put(k, e.target.value)}>{first != null && <option value="">{first}</option>}{opts.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}</select>
  const here = (l, k) => l.filter((x) => x.city === f.city && (x.active || x.id === rec?.[k]))
  const row = (k, label, ur, child, o = {}) => <F key={k} k={k} label={label} ur={ur} err={errs[k]} {...o}>{child}</F>

  async function submit(e) {
    e.preventDefault()
    const bad = problems(f, user); setErrs(bad)
    const first = Object.keys(bad)[0]
    if (first) { setMsg('Some details are missing. They are marked in red.'); setTimeout(() => document.querySelector('.f.err')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); return }
    setBusy(true); setMsg('')
    try {
      const r = await api.save(f, user); let text = rec ? `${r.ref} saved` : `${r.ref} reported`
      if (files.length) try { await api.addPhotos(r.id, files) } catch (x) { text += `, but the photos did not upload: ${x.message}` }
      setFiles([]); setEdit(false); await saved(r, text)
    } catch (x) { setMsg(x.message) }
    setBusy(false)
  }
  if (id && !rec) return <p className="none">This incident is not available to you.</p>
  const show = (k, v) => (v == null || v === '' ? (['actual_cost', 'estimated_cost', 'recovery', 'penalty'].includes(k) ? 'Pending' : 'Not given') : { route_id: look.route, driver_id: (x) => `${look.driver(x)} (${look.employee(x)})`, vehicle_id: look.vehicle, incident_date: niceDate, incident_time: (x) => x.slice(0, 5), police: (x) => (x ? 'Yes' : 'No'), estimated_cost: rs, actual_cost: rs, recovery: rs, penalty: rs }[k]?.(v) ?? String(v))
  const Facts = ({ keys }) => <dl className="detail">{keys.map((k) => <div key={k} className={['description', 'action_taken'].includes(k) ? 'wide' : ''}><dt>{LABEL[k]}</dt><dd>{show(k, rec[k])}</dd></div>)}</dl>

  return <>
    <button className="link back" onClick={() => go({ page: 'list' })}><ArrowLeft size={17} />All incidents</button>
    <header className="head"><h1>{rec ? rec.ref : 'Report an incident'}</h1>{rec && !edit && <div className="row"><span className={'st ' + rec.status}>{rec.status}</span>{editable && <button className="btn main" onClick={() => setEdit(true)}>{judge && rec.status !== 'Closed' ? 'Update' : 'Edit'}</button>}</div>}</header>
    {msg && <p className="bad" role="alert">{msg}</p>}
    {edit && editable ? <form className="form" onSubmit={submit} noValidate>
      {rec && judge && <fieldset><legend>Progress</legend>{row('status', 'Status', 'حیثیت', sel('status', STATUSES), { hint: 'Closing needs the actual cost, driver guilty and action taken.' })}</fieldset>}
      <fieldset><legend>When and where</legend>
        {row('incident_date', 'Date', 'تاریخ', inp('incident_date', { type: 'date', max: localDate() }))}{row('incident_time', 'Time', 'وقت', inp('incident_time', { type: 'time' }))}
        {row('city', 'City', 'شہر', user.role === 'supervisor' ? <input value={f.city} readOnly /> : sel('city', data.cities.filter((c) => c.active || c.name === rec?.city).map((c) => c.name), 'Choose a city'))}
        {row('route_id', 'Route', 'روٹ', sel('route_id', here(data.routes, 'route_id').map((x) => [x.id, `${x.code} ${x.name}`]), f.city ? 'Not on a route' : 'Choose the city first'))}
        {row('location', 'Exact place', 'جگہ', inp('location', { placeholder: 'Road and a landmark' }), { wide: true })}
      </fieldset>
      <fieldset><legend>Driver and bus</legend>
        {row('driver_id', 'Driver', 'ڈرائیور', sel('driver_id', here(data.drivers, 'driver_id').map((x) => [x.id, `${x.name}, ${x.employee_id}`]), f.city ? 'Choose a driver' : 'Choose the city first'), { hint: 'The employee ID comes with the name.' })}
        {row('vehicle_id', 'Bus', 'بس', sel('vehicle_id', here(data.vehicles, 'vehicle_id').map((x) => [x.id, x.number]), f.city ? 'Choose a bus' : 'Choose the city first'))}
      </fieldset>
      <fieldset><legend>What happened</legend>
        {row('type', 'Type', 'قسم', sel('type', TYPES, 'Choose one'))}{row('severity', 'Severity', 'شدت', sel('severity', SEVERITIES, 'Choose one'))}
        {row('description', 'Description', 'تفصیل', <textarea rows={4} value={f.description} onChange={(e) => put('description', e.target.value)} placeholder="Only the facts, in order" />, { wide: true })}
        {row('injuries', 'People injured', 'زخمی افراد', inp('injuries', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('third_party', 'Other vehicle or person', 'دوسرا فریق', inp('third_party', { placeholder: 'Car, motorcycle, pedestrian' }), { hint: 'Leave empty if there was none.' })}
        {row('police', 'Police called', 'پولیس', <select value={f.police ? 'y' : 'n'} onChange={(e) => put('police', e.target.value === 'y')}><option value="n">No</option><option value="y">Yes</option></select>)}{f.police && row('police_ref', 'Police report number', 'رپورٹ نمبر', inp('police_ref'))}
      </fieldset>
      <fieldset><legend>Cost in rupees</legend>
        {row('estimated_cost', 'Estimated cost', 'اندازاً خرچ', inp('estimated_cost', { type: 'number', min: 0, inputMode: 'numeric' }), { hint: 'Leave empty if not known yet. It will show as Pending.' })}
        {judge && <>{row('actual_cost', 'Actual cost', 'اصل خرچ', inp('actual_cost', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('recovery', 'Recovery', 'وصولی', inp('recovery', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('penalty', 'Penalty', 'جرمانہ', inp('penalty', { type: 'number', min: 0, inputMode: 'numeric' }))}</>}
      </fieldset>
      {judge && rec && <fieldset><legend>Investigation</legend>{row('driver_guilty', 'Driver guilty', 'ڈرائیور قصوروار', sel('driver_guilty', ['Pending', 'Yes', 'No']))}{row('root_cause', 'Root cause', 'اصل وجہ', sel('root_cause', CAUSES, 'Not decided yet'))}{row('action_taken', 'Action taken', 'کارروائی', <textarea rows={3} value={f.action_taken} onChange={(e) => put('action_taken', e.target.value)} />, { wide: true })}</fieldset>}
      <fieldset><legend>Photos</legend><div className="pics wide">{previews.map((u, n) => <figure key={u}><img src={u} alt={`New photo ${n + 1}`} /><button type="button" aria-label={`Remove photo ${n + 1}`} onClick={() => setFiles(files.filter((_, x) => x !== n))}><X size={16} /></button></figure>)}<label className="shoot"><Camera size={24} /><span>Add photos</span><input type="file" accept="image/*" multiple onChange={(e) => { setFiles([...files, ...e.target.files].slice(0, 6)); setDirty(true); e.target.value = '' }} /></label></div><p className="hint wide">Up to 6 at a time. They stay attached to this incident.</p></fieldset>
      <div className="save"><button className="btn main" disabled={busy}>{busy ? 'Saving…' : rec ? 'Save changes' : 'Report incident'}</button><button type="button" className="btn" onClick={() => { if (rec) { setF(fresh()); setFiles([]); setErrs({}); setMsg(''); setDirty(false); setEdit(false) } else go({ page: 'list' }) }}>{rec ? 'Discard changes' : 'Cancel'}</button></div>
    </form> : rec && <div className="record">
      <section className="box"><h2>What happened</h2><Facts keys={['description', 'incident_date', 'incident_time', 'type', 'severity', 'injuries', 'city', 'route_id', 'location', 'third_party', 'police', ...(rec.police ? ['police_ref'] : [])]} /></section>
      <section className="box"><h2>Driver and bus</h2><Facts keys={['driver_id', 'vehicle_id']} /></section>
      <section className="box"><h2>Cost</h2><Facts keys={['estimated_cost', 'actual_cost', 'recovery', 'penalty']} /></section>
      <section className="box"><h2>Investigation</h2><Facts keys={['driver_guilty', 'root_cause', 'action_taken']} /></section>
      <section className="box"><h2>Photos</h2>{photos.length ? <div className="pics">{photos.map((u, n) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Photo ${n + 1} of ${rec.ref}`} /></a>)}</div> : <p className="none">No photos yet.</p>}</section>
      <section className="box"><h2>History</h2>{history.length ? <ol className="hist">{history.map((h) => <li key={h.id}><b>{h.by_name}</b> <time>{new Date(h.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>{Object.keys(h.changes).length ? Object.entries(h.changes).map(([k, [a, b]]) => <p key={k}>{LABEL[k] || k}: {show(k, a)} → {show(k, b)}</p>) : <p>Reported the incident</p>}</li>)}</ol> : <p className="none">No changes recorded.</p>}</section>
    </div>}
  </>
}
