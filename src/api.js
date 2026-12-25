// One interface, two sources: Supabase when config.js is filled in, otherwise this browser's own storage.
import { createClient } from '@supabase/supabase-js'
import * as store from './local'
import { config, can, tidyCode } from './model'

export const isLocal = !config.supabaseUrl
const FIELDS = ['incident_date', 'incident_time', 'city', 'route', 'driver_name', 'driver_code', 'fc_name', 'fc_code', 'vehicle_no', 'location', 'type', 'severity', 'injuries', 'third_party', 'police', 'police_ref', 'description', 'remarks', 'estimated_cost']
const JUDGED = ['actual_cost', 'recovery', 'penalty', 'driver_guilty', 'root_cause', 'action_taken', 'status']
const clean = (f, user) => {
  const out = {}
  for (const k of can.judge(user) ? [...FIELDS, ...JUDGED] : FIELDS) {
    let v = f[k]
    if (['estimated_cost', 'actual_cost', 'recovery', 'penalty'].includes(k)) v = v === '' || v == null ? null : Number(v)
    if (k === 'injuries') v = Number(v) || 0
    if (['driver_code', 'fc_code', 'vehicle_no'].includes(k)) v = tidyCode(v)
    out[k] = typeof v === 'string' ? v.trim() : v ?? null
  }
  return out
}
async function shrink(file) { // phone photos become small JPEGs before upload
  const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This photo could not be read'))), 'image/jpeg', 0.78))
}

function live() {
  const db = createClient(config.supabaseUrl, config.supabaseKey)
  const run = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data }
  const all = async (table, order) => { const out = []; for (let i = 0; ; i += 1000) { const p = await run(db.from(table).select('*').order(order).order(table === 'cities' ? 'name' : 'id').range(i, i + 999)); out.push(...p); if (p.length < 1000) return out } }
  return {
    async user() {
      const { data } = await db.auth.getSession()
      if (!data.session) return null
      const p = (await run(db.from('profiles').select('*').eq('id', data.session.user.id)))[0]
      return p || null
    },
    watch(f) { const { data } = db.auth.onAuthStateChange((e) => setTimeout(() => f(e), 0)); return () => data.subscription.unsubscribe() },
    async signIn(email, password) { const { error } = await db.auth.signInWithPassword({ email, password }); if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password do not match.' : error.message) },
    signOut: () => db.auth.signOut(),
    async forgot(email) { const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.href.split('#')[0] }); if (error) throw new Error(error.message) },
    async setPassword(password) { const { error } = await db.auth.updateUser({ password }); if (error) throw new Error(error.message) },
    async lists() { const [cities, routes, drivers, vehicles] = await Promise.all([all('cities', 'name'), all('routes', 'code'), all('drivers', 'name'), all('vehicles', 'number')]); return { cities, routes, drivers, vehicles } },
    incidents: () => all('incidents', 'incident_date'),
    async save(f, user) {
      const row = clean(f, user)
      if (!f.id) return (await run(db.from('incidents').insert(row).select()))[0]
      const r = await run(db.from('incidents').update(row).eq('id', f.id).eq('updated_at', f.updated_at).select())
      if (!r.length) throw new Error('Someone else changed this incident while you had it open. Go back, open it again and redo your change.')
      return r[0]
    },
    history: (id) => run(db.from('incident_history').select('*').eq('incident_id', id).order('id', { ascending: false })),
    async photos(id) {
      const rows = await run(db.from('incident_photos').select('*').eq('incident_id', id).order('id'))
      if (!rows.length) return []
      return (await run(db.storage.from('incident-photos').createSignedUrls(rows.map((r) => r.path), 3600))).map((s, n) => ({ url: s.signedUrl, kind: rows[n].kind })).filter((p) => p.url)
    },
    async photoFiles(id) { const out = []; for (const p of await this.photos(id)) { const r = await fetch(p.url); if (!r.ok) throw new Error('A photo could not be downloaded'); out.push({ kind: p.kind, blob: await r.blob() }) } return out },
    async addPhotos(id, files, kind) { for (const file of files) { const path = `${id}/${crypto.randomUUID()}.jpg`; await run(db.storage.from('incident-photos').upload(path, await shrink(file), { contentType: 'image/jpeg' })); await run(db.from('incident_photos').insert({ incident_id: id, path, kind })) } },
    profiles: () => all('profiles', 'email'),
    async saveRow(table, { id, ...row }) { const r = await run(id ? db.from(table).update(row).eq('id', id).select() : db.from(table).insert(row).select()); if (!r.length) throw new Error('You do not have access to change this.') },
  }
}

function local() {
  let me = null
  const mine = (l) => (me.role === 'supervisor' ? l.filter((x) => x.city === me.city) : l), stamp = () => new Date().toISOString()
  const log = (d, id, changes) => d.history.unshift({ id: (d.history[0]?.id || 0) + 1, incident_id: id, at: stamp(), by_name: me.full_name, changes })
  try { for (const k of ['incident-desk-demo-v1', 'incident-desk-demo-v2']) localStorage.removeItem(k) } catch { /* the old sample data was never here */ }
  return {
    user: async () => (me ? (me = await store.read((d) => d.profiles.find((p) => p.id === me.id))) : null), watch: () => () => {},
    async signIn(id) { const p = await store.read((d) => d.profiles.find((x) => x.id === id)); if (!p.active) throw new Error('The admin has switched this one off.'); me = p },
    async signOut() { me = null },
    lists: () => store.read((d) => ({ cities: d.cities, routes: mine(d.routes), drivers: mine(d.drivers), vehicles: mine(d.vehicles), changed: d.changed, backup: d.backup })),
    incidents: () => store.read((d) => d.incidents.filter((i) => can.see(me, i))),
    async save(f) {
      navigator.storage?.persist?.().catch(() => {}) // ask the browser not to clear this under pressure
      const row = clean(f, me)
      return store.write((d) => {
        if (f.id) {
          const old = d.incidents.find((i) => i.id === f.id)
          if (!old || old.updated_at !== f.updated_at) throw new Error('This incident was changed in another tab while you had it open. Go back, open it again and redo your change.')
          const ch = {}; for (const k in row) if (row[k] !== old[k]) ch[k] = [old[k], row[k]]
          Object.assign(old, row, { updated_at: stamp() }); if (Object.keys(ch).length) log(d, old.id, ch); return { ...old }
        }
        const n = { actual_cost: null, recovery: null, penalty: null, driver_guilty: 'Pending', root_cause: '', action_taken: '', ...row, status: 'Reported', id: crypto.randomUUID(), ref: `SND-${f.incident_date.slice(0, 4)}-${String(d.next++).padStart(5, '0')}`, created_by: me.id, updated_at: stamp() }
        d.incidents.push(n); log(d, n.id, {}); return { ...n }
      })
    },
    history: (id) => store.read((d) => d.history.filter((h) => h.incident_id === id)),
    photos: async (id) => (await store.photosOf(id)).map((p) => ({ url: URL.createObjectURL(p.blob), kind: p.kind })),
    photoFiles: (id) => store.photosOf(id),
    async addPhotos(id, files, kind) { for (const f of files) { const blob = await shrink(f); await store.write((_, p) => { p.add({ incident: id, kind, blob }) }) } },
    profiles: () => store.read((d) => d.profiles),
    async saveRow(table, { id, ...row }) {
      await store.write((d) => {
        const l = d[table], twin = (k, same = () => true) => row[k] && l.some((x) => x.id !== id && x[k] === row[k] && same(x))
        if (twin('employee_id') || twin('number') || twin('code', (x) => x.city === row.city)) throw new Error('That one is already on the list.')
        if (id) Object.assign(l.find((x) => x.id === id), row); else l.push({ id: Math.max(0, ...l.map((x) => x.id)) + 1, active: true, ...row })
      })
    },
  }
}
export const api = isLocal ? local() : live()
