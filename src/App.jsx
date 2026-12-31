import { useCallback, useEffect, useState } from 'react'
import { ChartColumn, Banknote, ClipboardList, LogOut, Plus, Settings2 } from 'lucide-react'
import { api, isLocal } from './api'
import { backupFile, markBackup } from './local'
import { can, config, localDate, niceDate, ROLES } from './model'
import { Login, NewPassword } from './Login.jsx'
import Month from './Month.jsx'
import List from './List.jsx'
import Incident from './Incident.jsx'
import Money from './Money.jsx'
import Setup from './Setup.jsx'

export function Name({ small }) {
  return <div className={'name' + (small ? ' small' : '')}><strong>Incident Desk</strong><span>{config.organisation}, {config.region}</span></div>
}

export default function App() {
  const [user, setUser] = useState(undefined), [recover, setRecover] = useState(false), [data, setData] = useState(null), [error, setError] = useState('')
  const [view, setView] = useState({ page: 'month' }), [dirty, setDirty] = useState(false), [note, setNote] = useState('')
  const load = useCallback(async () => {
    try { setError(''); const [lists, incidents] = await Promise.all([api.lists(), api.incidents()]); setData({ ...lists, incidents }) } catch (e) { setError(e.message) }
  }, [])
  const refreshUser = useCallback(async () => { try { setUser(await api.user()) } catch (e) { setError(e.message); setUser(null) } }, [])
  useEffect(() => { refreshUser(); return api.watch((e) => { if (e === 'PASSWORD_RECOVERY') setRecover(true); if (e === 'SIGNED_OUT') { setUser(null); setData(null) } }) }, [refreshUser])
  useEffect(() => { if (user?.active) load() }, [user, load])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 4500); return () => clearTimeout(t) }, [note])
  useEffect(() => { if (!dirty) return; const f = (e) => e.preventDefault(); addEventListener('beforeunload', f); return () => removeEventListener('beforeunload', f) }, [dirty])
  const [ask, setAsk] = useState(null)
  const go = (v, force) => { if (dirty && !force) return setAsk(v); setDirty(false); setAsk(null); setView(v); scrollTo(0, 0) }
  if (user === undefined) return <p className="wait">Opening…</p>
  if (recover) return <NewPassword done={() => { setRecover(false); refreshUser() }} />
  if (!user) return <Login onIn={refreshUser} />
  const out = async () => { await api.signOut(); setUser(null); setData(null); setDirty(false); setAsk(null); setView({ page: 'month' }) }
  if (!user.active) return <main className="gate"><div className="card"><Name /><h1>Your login is not switched on yet</h1><p>Ask the admin to give {user.email} a role.</p><button className="btn" onClick={out}>Sign out</button></div></main>

  const tabs = [['month', 'Month', ChartColumn], ['list', 'Incidents', ClipboardList], ['money', 'Recoveries', Banknote], ...(can.admin(user) ? [['setup', 'Setup', Settings2]] : [])]
  const backup = async () => { // the file is the only copy outside this browser
    try { const url = URL.createObjectURL(await backupFile()), a = document.createElement('a'); a.href = url; a.download = `incident-desk-backup-${localDate()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); await markBackup(); await load(); setNote('Backup downloaded. Keep the file somewhere safe.') } catch (e) { setError('The backup could not be made: ' + e.message) }
  }
  const saved = async (i, message) => { setDirty(false); await load(); setNote(message); setView({ page: 'incident', id: i.id }); scrollTo(0, 0) }
  const common = { user, data, go, setNote }
  return (
    <div className="shell">
      <aside className="side">
        <Name />
        <nav aria-label="Main">
          {can.add(user) && <button className="add" onClick={() => go({ page: 'incident', id: null })}><Plus size={20} /><span>Report<i> incident</i></span></button>}
          {tabs.map(([id, label, Icon]) => <button key={id} aria-current={view.page === id ? 'page' : undefined} onClick={() => go({ page: id })}><Icon size={20} /><span>{label}</span></button>)}
        </nav>
        <div className="me"><div><b>{user.full_name || user.email}</b><span>{ROLES[user.role]}{user.city && `, ${user.city}`}</span></div><button onClick={out} aria-label="Sign out"><LogOut size={18} /></button></div>
      </aside>
      <main className="page">
        {isLocal ? data && <p className={'pilot' + (data.changed >= 10 ? ' due' : '')}><span>Saved only in this browser, on this computer. {data.backup ? `Last backup ${niceDate(localDate(new Date(data.backup)))}${data.changed ? `, ${data.changed} ${data.changed === 1 ? 'change' : 'changes'} since.` : '.'}` : 'No backup yet.'}</span>{can.admin(user) && <button className="link" onClick={backup}>Download backup</button>}</p>
          : config.pilot && <p className="pilot">Internal pilot. Not an official public website.</p>}
        {error && <p className="bad" role="alert">{error} <button className="link" onClick={load}>Try again</button></p>}
        {!data ? !error && <p className="wait">Loading incidents…</p>
          : view.page === 'month' ? <Month {...common} />
          : view.page === 'list' ? <List key={JSON.stringify(view)} {...common} start={view} />
          : view.page === 'money' ? <Money {...common} />
          : view.page === 'setup' && can.admin(user) ? <Setup {...common} reload={load} backup={backup} />
          : <Incident key={view.id || 'new' + (view.date || '')} {...common} id={view.id} date={view.date} saved={saved} setDirty={setDirty} />}
      </main>
      {ask && <div className="veil"><div className="card ask" role="alertdialog" aria-label="Unsaved changes"><h2>Leave without saving?</h2><p>What you typed on this incident will be lost.</p><div className="row"><button className="btn main" autoFocus onClick={() => setAsk(null)}>Keep editing</button><button className="btn" onClick={() => go(ask, true)}>Leave</button></div></div></div>}
      <div className="note" role="status">{note && <span>{note}</span>}</div>
    </div>
  )
}
