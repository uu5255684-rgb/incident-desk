import { useEffect, useState } from 'react'
import { api, isLocal } from './api'
import { erase, readBackup, restore } from './local'
import { niceDate, localDate, ROLES, tidyCode } from './model'

const SETS = { drivers: ['Drivers', [['employee_id', 'Employee ID', 'EVP-1234'], ['name', 'Name']]], vehicles: ['Buses', [['number', 'Bus number', 'KHI-012']]], routes: ['Routes', [['code', 'Route code', 'R-1'], ['name', 'Route name']]] }
export default function Setup({ user, data, reload, backup, setNote }) {
  const [tab, setTab] = useState('users'), [people, setPeople] = useState([]), [msg, setMsg] = useState(''), [draft, setDraft] = useState({}), [q, setQ] = useState(''), [ask, setAsk] = useState(null)
  const loadPeople = () => api.profiles().then(setPeople).catch((e) => setMsg(e.message))
  useEffect(() => { loadPeople() }, [])
  const act = async (f, text) => { setMsg(''); try { await f(); setNote(text); return true } catch (e) { setMsg(/duplicate/.test(e.message) ? 'That one is already on the list.' : e.message) } }
  const person = (p, change) => act(async () => { const { role, city, active, full_name } = { ...p, ...change }; if (active && role === 'supervisor' && !city) throw new Error('Choose a city for a supervisor first, then switch the login on.'); await api.saveRow('profiles', { id: p.id, role, city, active, full_name }); await loadPeople() }, 'User saved')
  const cities = data.cities.map((c) => <option key={c.name}>{c.name}</option>), set = SETS[tab]
  async function add(e) {
    e.preventDefault(); const row = { city: draft.city }
    for (const [k] of set[1]) row[k] = (draft[k] || '').trim()
    if (tab === 'drivers') { const m = row.employee_id.toUpperCase().match(/^([A-Z]+)[\s-]*(\d+)$/); if (!m) return setMsg('Write the employee ID as letters and a number, such as EVP-1234.'); row.employee_id = m[1] + '-' + m[2] }
    if (tab === 'vehicles') row.number = tidyCode(row.number)
    if (await act(async () => { await api.saveRow(tab, row); await reload() }, 'Added')) setDraft({ city: draft.city })
  }
  return <>
    <header className="head"><h1>Setup</h1></header>
    <div className="tabs" role="group" aria-label="Setup lists">{[['users', 'Users'], ...Object.entries(SETS).map(([k, v]) => [k, v[0]])].map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setMsg(''); setDraft({}); setQ('') }}>{l}</button>)}</div>
    {msg && <p className="bad" role="alert">{msg}</p>}
    {tab === 'users' ? <section className="box"><p className="hint">{isLocal ? 'These are the four ways to open the app on this computer. Personal logins with passwords come with the online version.' : 'Add a new login in Supabase under Authentication, Users. It then appears here, switched off, until you give it a role.'}</p>
      <ul className="people">{people.map((p) => { const self = p.id === user.id; return <li key={p.id}><div><input aria-label={`Name of ${p.email}`} defaultValue={p.full_name} disabled={self} placeholder="Full name" onBlur={(e) => e.target.value.trim() !== p.full_name && person(p, { full_name: e.target.value.trim() })} /><small>{p.email}{self && ', this is you'}</small></div>
        <select aria-label={`Role of ${p.email}`} value={p.role} disabled={self} onChange={(e) => person(p, { role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label={`City of ${p.email}`} value={p.city || ''} disabled={self} onChange={(e) => person(p, { city: e.target.value || null })}><option value="">All cities</option>{cities}</select>
        <label className="sw"><input type="checkbox" checked={p.active} disabled={self} onChange={(e) => person(p, { active: e.target.checked })} />{p.active ? 'On' : 'Off'}</label></li> })}</ul></section>
      : <section className="box"><p className="hint">These appear as suggestions while typing. Anything that is not here can still be typed on the form.</p><form className="adder" onSubmit={add}>{set[1].map(([k, l, ph]) => <label key={k} className="f"><span>{l}</span><input required placeholder={ph} value={draft[k] || ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} /></label>)}<label className="f"><span>City</span><select required value={draft.city || ''} onChange={(e) => setDraft({ ...draft, city: e.target.value })}><option value="">Choose a city</option>{cities}</select></label><button className="btn main">Add</button></form>
        <input type="search" aria-label="Search this list" placeholder={`Search ${data[tab].length} ${set[0].toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="lines">{data[tab].filter((x) => Object.values(x).join(' ').toLowerCase().includes(q.toLowerCase())).slice(0, 200).map((x) => <li key={x.id}><div><span className={x.active ? '' : 'off'}>{set[1].map(([k]) => x[k]).join(', ')} <small>{x.city}</small></span><button className="link" onClick={() => act(async () => { await api.saveRow(tab, { id: x.id, active: !x.active }); await reload() }, 'Saved')}>{x.active ? 'Hide from form' : 'Show in form'}</button></div></li>)}</ul></section>}
    {isLocal && <section className="box keep"><h2>Backup</h2><p className="hint">Your incidents and photos exist only in this browser. Clearing the browser's data, or losing this computer, loses them. Download a backup every week and keep it on another drive. A backup holds staff names and photos, so share it with care.</p>
      <div className="row"><button className="btn main" onClick={backup}>Download backup</button><label className="btn file">Restore a backup<input type="file" accept=".json,application/json" onChange={async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file) return; setMsg(''); try { const b = await readBackup(file); setAsk({ title: 'Replace everything with this backup?', text: `The backup is from ${niceDate(localDate(new Date(b.made)))} and has ${b.data.incidents.length} incidents. The ${data.incidents.length} incidents in the app now will be replaced.`, yes: 'Replace', run: () => restore(b), done: 'Backup restored' }) } catch (x) { setMsg(x.message) } }} /></label>
      <button className="btn" disabled={!data.incidents.length} onClick={() => setAsk({ title: 'Erase every incident?', text: `All ${data.incidents.length} incidents, their photos and your lists will be gone for good, unless you have a backup.`, yes: 'Erase everything', run: erase, done: 'Everything erased' })}>Erase everything</button></div></section>}
    {ask && <div className="veil"><div className="card ask" role="alertdialog" aria-label={ask.title}><h2>{ask.title}</h2><p>{ask.text}</p><div className="row"><button className="btn main" autoFocus onClick={() => setAsk(null)}>Cancel</button><button className="btn" onClick={async () => { const x = ask; setAsk(null); if (await act(x.run, x.done)) { await reload(); await loadPeople() } }}>{ask.yes}</button></div></div></div>}
  </>
}
