import { cloneElement, useEffect, useId, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, Camera, X } from 'lucide-react'
import { api } from './api'
import ExcelButton from './ExcelButton.jsx'
import { can, CAUSES, localDate, niceDate, problems, rs, SEVERITIES, STATUSES, tidyCode, TYPES } from './model'

const LABEL = { incident_date: 'Date', incident_time: 'Time', city: 'City', route: 'Route', driver_name: 'Driver name', driver_code: 'Driver ID', fc_name: 'F.C name', fc_code: 'F.C ID', vehicle_no: 'Bus number', location: 'Location', type: 'Type', severity: 'Severity', injuries: 'People injured', third_party: 'Third party', police: 'Police called', police_ref: 'Police report', description: 'Description', remarks: 'Remarks', estimated_cost: 'Estimated damage cost', actual_cost: 'Damage cost', recovery: 'Recovery', penalty: 'Penalty', driver_guilty: 'Driver guilty', root_cause: 'Root cause', action_taken: 'Action taken', status: 'Status' }
function F({ k, label, ur, err, hint, wide, children }) {
  const id = useId()
  return <div className={'f' + (wide ? ' wide' : '') + (err ? ' err' : '')} data-field={k}><label htmlFor={id}><span>{label}</span>{ur && <i lang="ur" dir="rtl">{ur}</i>}</label>{cloneElement(children, { id, 'aria-invalid': !!err || undefined, 'aria-describedby': err || hint ? id + 'h' : undefined })}{(err || hint) && <small id={id + 'h'}>{err || hint}</small>}</div>
}
// Suggestions come from the Setup lists and from earlier incidents, but anything can be typed.
function Offer({ id, rows }) { return <datalist id={id}>{rows.slice(0, 400).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</datalist> }
function Shots({ files, setFiles, label, onAdd }) {
  const urls = useMemo(() => files.map((x) => URL.createObjectURL(x)), [files])
  useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls])
  return <div className="pics wide">{urls.map((u, n) => <figure key={u}><img src={u} alt={`New picture ${n + 1}`} /><button type="button" aria-label={`Remove picture ${n + 1}`} onClick={() => setFiles(files.filter((_, x) => x !== n))}><X size={16} /></button></figure>)}<label className="shoot"><Camera size={24} /><span>{label}</span><input type="file" accept="image/*" multiple onChange={(e) => { setFiles([...files, ...e.target.files].slice(0, 6)); onAdd(); e.target.value = '' }} /></label></div>
}
export default function Incident({ user, data, go, id, date, saved, setDirty, setNote }) {
  const rec = id && data.incidents.find((i) => i.id === id), editable = rec ? can.edit(user, rec) : can.add(user), judge = can.judge(user)
  const [edit, setEdit] = useState(!rec), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [errs, setErrs] = useState({}), [files, setFiles] = useState([]), [proof, setProof] = useState([]), [photos, setPhotos] = useState([]), [history, setHistory] = useState([])
  const blank = () => ({ incident_date: date || localDate(), incident_time: '', city: user.role === 'supervisor' ? user.city || '' : '', route: '', driver_name: '', driver_code: '', fc_name: '', fc_code: '', vehicle_no: '', location: '', type: '', severity: '', injuries: 0, third_party: '', police: false, police_ref: '', description: '', remarks: '', estimated_cost: '', actual_cost: '', recovery: '', penalty: '', driver_guilty: 'Pending', root_cause: '', action_taken: '', status: 'Reported' })
  const fresh = () => (rec ? { ...rec, incident_time: rec.incident_time.slice(0, 5) } : blank()), [f, setF] = useState(fresh)
  useEffect(() => { if (!edit) setF(fresh()) }, [rec]) // eslint-disable-line
  useEffect(() => { if (!rec) return; let on = true; Promise.all([api.photos(rec.id), api.history(rec.id)]).then(([p, h]) => { if (on) { setPhotos(p); setHistory(h) } }).catch((e) => on && setMsg(e.message)); return () => { on = false } }, [rec])
  const known = useMemo(() => {
    const d = new Map(), c = new Map(), v = new Set(data.vehicles.filter((x) => x.active).map((x) => x.number))
    for (const x of data.drivers) if (x.active) d.set(x.employee_id, x.name)
    for (const i of data.incidents) { if (i.driver_code) d.set(i.driver_code, i.driver_name); if (i.fc_code) c.set(i.fc_code, i.fc_name); v.add(i.vehicle_no) }
    return { driver: [...d], fc: [...c].filter((x) => x[1]), bus: [...v].sort() }
  }, [data])
  const put = (k, v) => { setF((o) => ({ ...o, [k]: v, ...(k === 'city' ? { route: '' } : {}) })); setErrs((e) => ({ ...e, [k]: undefined })); setDirty(true) }
  // On leaving a box, a known name fills its ID and a known ID fills its name, if the other box is empty.
  // Changing the box again removes what was filled in, so an ID never stays with the wrong name.
  const filled = useRef({})
  const type = (k, other, v) => { put(k, v); if (filled.current[other] && filled.current[other] === f[other]) put(other, ''); delete filled.current[other] }
  const match = (w, k, other) => {
    const v = f[k] || '', hit = v.trim() && !f[other] ? known[w].filter((x) => (k.endsWith('_name') ? x[1].toLowerCase() === v.trim().toLowerCase() : x[0] === tidyCode(v))) : []
    if (hit.length === 1) { filled.current[other] = hit[0][k.endsWith('_name') ? 0 : 1]; flushSync(() => put(other, filled.current[other])) }
  }
  const who = (w, k, p) => { const other = w + (k.endsWith('_name') ? '_code' : '_name'); return <input value={f[k] ?? ''} autoComplete="off" list={k + '-offer'} onChange={(e) => type(k, other, e.target.value)} onBlur={() => match(w, k, other)} onFocus={(e) => { const box = e.target; if (filled.current[k]) box.select(); setTimeout(() => filled.current[k] && document.activeElement === box && box.select(), 30) }} {...p} /> }
  const inp = (k, p = {}) => <input value={f[k] ?? ''} onChange={(e) => put(k, e.target.value)} {...p} />
  const sel = (k, opts, first) => <select value={f[k] ?? ''} onChange={(e) => put(k, e.target.value)}>{first != null && <option value="">{first}</option>}{opts.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}</select>
  const routes = useMemo(() => [...new Set([...data.routes.filter((x) => x.active && (!f.city || x.city === f.city)).map((x) => `${x.code} ${x.name}`.trim()), ...data.incidents.filter((i) => i.route && (!f.city || i.city === f.city)).map((i) => i.route)])].sort(), [data, f.city])
  const row = (k, label, ur, child, o = {}) => <F key={k} k={k} label={label} ur={ur} err={errs[k]} {...o}>{child}</F>

  async function submit(e) {
    e.preventDefault()
    const bad = problems(f, user); setErrs(bad)
    const first = Object.keys(bad)[0]
    if (first) { setMsg('Some details are missing. They are marked in red.'); setTimeout(() => document.querySelector('.f.err')?.scrollIntoView({ block: 'center', behavior: 'smooth' })); return }
    setBusy(true); setMsg('')
    try {
      const r = await api.save(f, user); let text = rec ? `${r.ref} saved` : `${r.ref} reported`
      try { if (files.length) await api.addPhotos(r.id, files, 'incident'); if (proof.length) await api.addPhotos(r.id, proof, 'recovery') } catch (x) { text += `, but some pictures did not upload: ${x.message}` }
      setFiles([]); setProof([]); setEdit(false); await saved(r, text)
    } catch (x) { setMsg(x.message) }
    setBusy(false)
  }
  if (id && !rec) return <p className="none">This incident is not available to you.</p>
  const show = (k, v) => (v == null || v === '' ? (['actual_cost', 'estimated_cost', 'recovery', 'penalty'].includes(k) ? 'Pending' : 'Not given') : { incident_date: niceDate, incident_time: (x) => x.slice(0, 5), police: (x) => (x ? 'Yes' : 'No'), estimated_cost: rs, actual_cost: rs, recovery: rs, penalty: rs }[k]?.(v) ?? String(v))
  const pics = (kind) => photos.filter((p) => p.kind === kind)
  const Gallery = ({ kind }) => <div className="pics">{pics(kind).map((p, n) => <a key={p.url} href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={`${kind === 'recovery' ? 'Recovery evidence' : 'Photo'} ${n + 1} of ${rec.ref}`} /></a>)}</div>
  const Facts = ({ keys }) => <dl className="detail">{keys.map((k) => <div key={k} className={['description', 'remarks', 'action_taken'].includes(k) ? 'wide' : ''}><dt>{LABEL[k]}</dt><dd>{show(k, rec[k])}</dd></div>)}</dl>

  return <>
    <button className="link back" onClick={() => go({ page: 'list' })}><ArrowLeft size={17} />All incidents</button>
    <header className="head"><h1>{rec ? rec.ref : 'Report an incident'}</h1>{rec && !edit && <div className="row"><span className={'st ' + rec.status}>{rec.status}</span><ExcelButton one={rec} setNote={setNote} />{editable && <button className="btn main" onClick={() => setEdit(true)}>{judge && rec.status !== 'Closed' ? 'Update' : 'Edit'}</button>}</div>}</header>
    {msg && <p className="bad" role="alert">{msg}</p>}
    {edit && editable ? <form className="form" onSubmit={submit} noValidate>
      {rec && judge && <fieldset><legend>Progress</legend>{row('status', 'Status', 'حیثیت', sel('status', STATUSES), { hint: 'Closing needs the damage cost, driver guilty and action taken.' })}</fieldset>}
      <fieldset><legend>When and where</legend>
        {row('incident_date', 'Date', 'تاریخ', inp('incident_date', { type: 'date', max: localDate() }))}{row('incident_time', 'Time', 'وقت', inp('incident_time', { type: 'time' }))}
        {row('city', 'City', 'شہر', user.role === 'supervisor' ? <input value={f.city} readOnly /> : sel('city', data.cities.filter((c) => c.active || c.name === rec?.city).map((c) => c.name), 'Choose a city'))}
        {row('route', 'Route', 'روٹ', inp('route', { autoComplete: 'off', list: 'route-offer', placeholder: 'Type the route' }), { hint: 'Leave empty if the bus was not on a route.' })}<Offer id="route-offer" rows={routes.map((r) => [r])} />
        {row('location', 'Exact place', 'جگہ', inp('location', { placeholder: 'Road and a landmark' }), { wide: true })}
      </fieldset>
      <fieldset><legend>Driver, F.C and bus</legend>
        {row('driver_name', 'Driver name', 'ڈرائیور کا نام', who('driver', 'driver_name', { placeholder: 'Type the name' }))}{row('driver_code', 'Driver ID', 'ڈرائیور آئی ڈی', who('driver', 'driver_code', { placeholder: 'EVP-1234' }), { hint: 'Leave empty if not known. It will show under missing details.' })}
        {row('fc_name', 'F.C name', 'ایف سی کا نام', who('fc', 'fc_name', { placeholder: 'Type the name' }))}{row('fc_code', 'F.C ID', 'ایف سی آئی ڈی', who('fc', 'fc_code', { placeholder: 'Type the ID' }))}
        {row('vehicle_no', 'Bus number', 'بس نمبر', inp('vehicle_no', { autoComplete: 'off', list: 'vehicle_no-offer', placeholder: 'Type the bus number' }))}
        <Offer id="driver_name-offer" rows={known.driver.map(([c, n]) => [n, c])} /><Offer id="driver_code-offer" rows={known.driver} /><Offer id="fc_name-offer" rows={known.fc.map(([c, n]) => [n, c])} /><Offer id="fc_code-offer" rows={known.fc} /><Offer id="vehicle_no-offer" rows={known.bus.map((n) => [n])} />
      </fieldset>
      <fieldset><legend>What happened</legend>
        {row('type', 'Type', 'قسم', sel('type', TYPES, 'Choose one'))}{row('severity', 'Severity', 'شدت', sel('severity', SEVERITIES, 'Choose one'))}
        {row('description', 'Description', 'تفصیل', <textarea rows={4} value={f.description} onChange={(e) => put('description', e.target.value)} placeholder="Only the facts, in order" />, { wide: true })}
        {row('remarks', 'Remarks', 'ریمارکس', <textarea rows={2} value={f.remarks} onChange={(e) => put('remarks', e.target.value)} placeholder="Anything else worth noting" />, { wide: true })}
        {row('injuries', 'People injured', 'زخمی افراد', inp('injuries', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('third_party', 'Other vehicle or person', 'دوسرا فریق', inp('third_party', { placeholder: 'Car, motorcycle, pedestrian' }), { hint: 'Leave empty if there was none.' })}
        {row('police', 'Police called', 'پولیس', <select value={f.police ? 'y' : 'n'} onChange={(e) => put('police', e.target.value === 'y')}><option value="n">No</option><option value="y">Yes</option></select>)}{f.police && row('police_ref', 'Police report number', 'رپورٹ نمبر', inp('police_ref'))}
      </fieldset>
      <fieldset><legend>Damage and recovery, in rupees</legend>
        {row('estimated_cost', 'Estimated damage cost', 'نقصان کا اندازہ', inp('estimated_cost', { type: 'number', min: 0, inputMode: 'numeric' }), { hint: 'Leave empty if not known yet. It will show as Pending.' })}
        {judge && <>{row('actual_cost', 'Damage cost', 'نقصان کی رقم', inp('actual_cost', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('recovery', 'Recovery', 'وصولی', inp('recovery', { type: 'number', min: 0, inputMode: 'numeric' }))}{row('penalty', 'Penalty', 'جرمانہ', inp('penalty', { type: 'number', min: 0, inputMode: 'numeric' }))}<div className="proof wide"><b>Recovery evidence</b><p className="hint">Screenshot of the payment, receipt or agreement. Up to 6 pictures at a time.</p><Shots files={proof} setFiles={setProof} label="Add evidence" onAdd={() => setDirty(true)} /></div></>}
      </fieldset>
      {judge && rec && <fieldset><legend>Investigation</legend>{row('driver_guilty', 'Driver guilty', 'ڈرائیور قصوروار', sel('driver_guilty', ['Pending', 'Yes', 'No']))}{row('root_cause', 'Root cause', 'اصل وجہ', sel('root_cause', CAUSES, 'Not decided yet'))}{row('action_taken', 'Action taken', 'کارروائی', <textarea rows={3} value={f.action_taken} onChange={(e) => put('action_taken', e.target.value)} />, { wide: true })}</fieldset>}
      <fieldset><legend>Photos</legend><Shots files={files} setFiles={setFiles} label="Add photos" onAdd={() => setDirty(true)} /><p className="hint wide">Up to 6 at a time. They stay attached to this incident.</p></fieldset>
      <div className="save"><button className="btn main" disabled={busy}>{busy ? 'Saving…' : rec ? 'Save changes' : 'Report incident'}</button><button type="button" className="btn" onClick={() => { if (rec) { setF(fresh()); setFiles([]); setProof([]); setErrs({}); setMsg(''); setDirty(false); setEdit(false) } else go({ page: 'list' }) }}>{rec ? 'Discard changes' : 'Cancel'}</button></div>
    </form> : rec && <div className="record">
      <section className="box"><h2>What happened</h2><Facts keys={['description', 'remarks', 'incident_date', 'incident_time', 'type', 'severity', 'injuries', 'city', 'route', 'location', 'third_party', 'police', ...(rec.police ? ['police_ref'] : [])]} /></section>
      <section className="box"><h2>Driver, F.C and bus</h2><Facts keys={['driver_name', 'driver_code', 'fc_name', 'fc_code', 'vehicle_no']} /></section>
      <section className="box"><h2>Damage and recovery</h2><Facts keys={['estimated_cost', 'actual_cost', 'recovery', 'penalty']} />{pics('recovery').length > 0 && <div className="proof"><b>Recovery evidence</b><Gallery kind="recovery" /></div>}</section>
      <section className="box"><h2>Investigation</h2><Facts keys={['driver_guilty', 'root_cause', 'action_taken']} /></section>
      <section className="box"><h2>Photos</h2>{pics('incident').length ? <Gallery kind="incident" /> : <p className="none">No photos yet.</p>}</section>
      <section className="box"><h2>History</h2>{history.length ? <ol className="hist">{history.map((h) => <li key={h.id}><b>{h.by_name}</b> <time>{new Date(h.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</time>{Object.keys(h.changes).length ? Object.entries(h.changes).map(([k, [a, b]]) => <p key={k}>{LABEL[k] || k}: {show(k, a)} → {show(k, b)}</p>) : <p>Reported the incident</p>}</li>)}</ol> : <p className="none">No changes recorded.</p>}</section>
    </div>}
  </>
}
