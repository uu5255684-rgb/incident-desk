import { useEffect, useRef, useState } from 'react'
import { Bus, Map as MapIcon } from 'lucide-react'
import { config } from './model'
import { api, isLocal } from './api'
import { Name } from './App.jsx'

const ROLE = [['admin', 'Admin', 'Everything, including users and lists'], ['editor', 'Editor', 'Add, edit, investigate and close'], ['supervisor', 'Supervisor', 'One city, own reports'], ['viewer', 'Viewer', 'Look and download only']]
const PLACES = ['Karachi', 'Hyderabad', 'Mirpur Khas', 'Nawabshah', 'Sukkur', 'Larkana']
function Scene({ children }) {
  const canvas = useRef(), card = useRef(), labels = useRef({}), gate = useRef(), [mode, setMode] = useState('map'), [status, setStatus] = useState(''), [plain, setPlain] = useState(false)
  useEffect(() => {
    let off = false
    // keep the bus and the map in the space the card leaves free
    const inset = () => { const c = card.current; if (!c) return { x: 0, y: 0 }; return innerWidth > 860 ? { x: (innerWidth - c.offsetLeft) / 2, y: 0 } : { x: 0, y: Math.min(innerHeight * 0.3, c.offsetHeight / 2) } }
    Promise.all([import('./gate3d'), document.fonts.load('760 40px "Archivo Variable"')]).then(([m]) => { if (off) return; gate.current = m.createGate(canvas.current, { org: config.organisation, labels: labels.current, onStatus: setStatus, onMode: setMode, inset }) }).catch((e) => { console.warn(e); if (!off) setPlain(true) })
    return () => { off = true; gate.current?.dispose(); gate.current = null }
  }, [])
  const view = (m) => gate.current?.set(m)
  return <main className={'gate scene' + (plain ? ' plain' : '')}>
    {!plain && <><canvas ref={canvas} aria-label="A red bus driving across a 3D map of Sindh" role="img" />
      {PLACES.map((p) => <button key={p} className="place" style={{ '--at': { Karachi: '26%', Hyderabad: '88%', 'Mirpur Khas': '12%', Sukkur: '12%', Larkana: '88%' }[p] }} ref={(n) => { labels.current[p] = n }} onClick={() => { gate.current?.go(p) }} aria-label={`Send the bus to ${p}`}>{p}</button>)}
      <div className="views"><div role="group" aria-label="View"><button aria-pressed={mode === 'map'} onClick={() => view('map')}><MapIcon size={18} />Sindh</button><button aria-pressed={mode === 'ride'} onClick={() => view('ride')}><Bus size={18} />Ride</button></div>{status && <p><b>{status}</b><span>{mode === 'map' ? 'Choose a city to send the bus there' : 'Drag to look around'}</span></p>}</div></>}
    <div className="card" ref={card}>{children}</div>
  </main>
}
export function Login({ onIn }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const run = async (f) => { setBusy(true); setMsg(''); try { await f() } catch (e) { setMsg(e.message) } setBusy(false) }
  return (
    <Scene>
      <Name />
      {isLocal ? <>
        <h1>Choose who you are</h1><p>Everything is saved on this computer. There is no password here, so anyone using this browser can open it.</p>
        <div className="roles">{ROLE.map(([id, label, text]) => <button key={id} onClick={() => run(async () => { await api.signIn(id); await onIn() })}><b>{label}</b><span>{text}</span></button>)}</div>
        {msg && <p className="bad" role="alert">{msg}</p>}
      </> : <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api.signIn(email.trim(), password); await onIn() }) }}>
        <h1>Sign in</h1>
        <label className="f"><span>Email</span><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="f"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {msg && <p className="bad" role="alert">{msg}</p>}
        <button className="btn main" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <button type="button" className="link" onClick={() => (email ? run(async () => { await api.forgot(email.trim()); setMsg('If that email has a login, a reset link is on its way.') }) : setMsg('Type your email first.'))}>Forgot password?</button>
        <p className="hint">Internal staff only. Logins are created by the admin.</p>
      </form>}
    </Scene>
  )
}
export function NewPassword({ done }) {
  const [p, setP] = useState(''), [msg, setMsg] = useState('')
  return <main className="gate"><form className="card" onSubmit={async (e) => { e.preventDefault(); try { await api.setPassword(p); done() } catch (x) { setMsg(x.message) } }}><Name /><h1>Choose a new password</h1><label className="f"><span>New password, 10 characters or more</span><input type="password" autoComplete="new-password" minLength={10} required value={p} onChange={(e) => setP(e.target.value)} /></label>{msg && <p className="bad" role="alert">{msg}</p>}<button className="btn main">Save password</button></form></main>
}
