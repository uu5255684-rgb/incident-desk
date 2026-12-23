import { useState } from 'react'
import { api, isDemo } from './api'
import { Name } from './App.jsx'

const DEMO = [['admin', 'Admin', 'Everything, including users and lists'], ['editor', 'Editor', 'Add, edit, investigate and close'], ['supervisor', 'Supervisor', 'Karachi only, own reports'], ['viewer', 'Viewer', 'Look and download only']]
export function Login({ onIn }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const run = async (f) => { setBusy(true); setMsg(''); try { await f() } catch (e) { setMsg(e.message) } setBusy(false) }
  return (
    <main className="gate"><div className="card">
      <Name />
      {isDemo ? <>
        <h1>Choose who you are</h1><p>This is a demo with made-up data. Each role sees a different app. The real version asks for an email and password here.</p>
        <div className="roles">{DEMO.map(([id, label, text]) => <button key={id} onClick={() => run(async () => { await api.signIn(id); await onIn() })}><b>{label}</b><span>{text}</span></button>)}</div>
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
    </div></main>
  )
}
export function NewPassword({ done }) {
  const [p, setP] = useState(''), [msg, setMsg] = useState('')
  return <main className="gate"><form className="card" onSubmit={async (e) => { e.preventDefault(); try { await api.setPassword(p); done() } catch (x) { setMsg(x.message) } }}><Name /><h1>Choose a new password</h1><label className="f"><span>New password, 10 characters or more</span><input type="password" autoComplete="new-password" minLength={10} required value={p} onChange={(e) => setP(e.target.value)} /></label>{msg && <p className="bad" role="alert">{msg}</p>}<button className="btn main">Save password</button></form></main>
}
