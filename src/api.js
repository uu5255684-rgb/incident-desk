// One interface, two sources: Supabase when config.js is filled in, sample data otherwise.
import { createClient } from '@supabase/supabase-js'
import { config, localDate, shiftMonth, can, tidyCode, TYPES, CAUSES } from './model'

export const isDemo = !config.supabaseUrl
const FIELDS = ['incident_date', 'incident_time', 'city', 'route_id', 'driver_name', 'driver_code', 'fc_name', 'fc_code', 'vehicle_no', 'location', 'type', 'severity', 'injuries', 'third_party', 'police', 'police_ref', 'description', 'remarks', 'estimated_cost']
const JUDGED = ['actual_cost', 'recovery', 'penalty', 'driver_guilty', 'root_cause', 'action_taken', 'status']
const clean = (f, user) => {
  const out = {}
  for (const k of can.judge(user) ? [...FIELDS, ...JUDGED] : FIELDS) {
    let v = f[k]
    if (['estimated_cost', 'actual_cost', 'recovery', 'penalty'].includes(k)) v = v === '' || v == null ? null : Number(v)
    if (k === 'injuries') v = Number(v) || 0
    if (k === 'route_id') v = v ? Number(v) : null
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
    async addPhotos(id, files, kind) { for (const file of files) { const path = `${id}/${crypto.randomUUID()}.jpg`; await run(db.storage.from('incident-photos').upload(path, await shrink(file), { contentType: 'image/jpeg' })); await run(db.from('incident_photos').insert({ incident_id: id, path, kind })) } },
    profiles: () => all('profiles', 'email'),
    async saveRow(table, { id, ...row }) { const r = await run(id ? db.from(table).update(row).eq('id', id).select() : db.from(table).insert(row).select()); if (!r.length) throw new Error('You do not have access to change this.') },
  }
}

function demo() {
  const OLD = 'incident-desk-demo-v1', KEY = 'incident-desk-demo-v2', pics = {}
  const cities = ['Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Mirpur Khas', 'Nawabshah'].map((name) => ({ name, active: true }))
  const profiles = [['admin', 'Sample admin'], ['editor', 'Sample editor'], ['supervisor', 'Sample supervisor', 'Karachi'], ['viewer', 'Sample manager']].map(([role, full_name, city]) => ({ id: role, email: role + '@example.com', full_name, role, city: city || null, active: true }))
  function seed() {
    let s = 4242; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(r() * a.length)]
    const routes = [], drivers = [], vehicles = [], incidents = []
    cities.forEach((c, ci) => {
      const big = ci ? 1 : 3, tag = ['KHI', 'HYD', 'SUK', 'LRK', 'MPK', 'NWS'][ci]
      for (let i = 1; i <= big * 2; i++) routes.push({ id: routes.length + 1, city: c.name, code: 'R-' + i, name: `Sample route ${i}`, active: true })
      for (let i = 0; i < big * 5; i++) drivers.push({ id: drivers.length + 1, employee_id: 'DEMO-' + (1001 + drivers.length), name: 'Sample driver ' + (drivers.length + 1), city: c.name, active: true })
      for (let i = 1; i <= big * 4; i++) vehicles.push({ id: vehicles.length + 1, number: `${tag}-${String(i).padStart(3, '0')}`, city: c.name, active: true })
    })
    const today = localDate(), text = { Collision: 'Another vehicle touched the bus while changing lanes.', Scratch: 'Side panel scraped while leaving the stop.', 'Glass damage': 'A window cracked during the trip.', Breakdown: 'Bus stopped on the route and passengers were moved to the next bus.', 'Passenger incident': 'A passenger slipped while boarding.', Other: 'Damage found during the evening check.' }
    for (let m = -11; m <= 0; m++) {
      const month = shiftMonth(today.slice(0, 7), m), n = 13 + Math.floor(r() * 12)
      for (let k = 0; k < n; k++) {
        const date = month + '-' + String(1 + Math.floor(r() * 28)).padStart(2, '0'); if (date > today) continue
        const city = r() < 0.5 ? 'Karachi' : pick(cities).name, mine = (l) => l.filter((x) => x.city === city), type = pick([...TYPES, 'Collision', 'Scratch']), age = -m * 30 + (Number(today.slice(8)) - Number(date.slice(8)))
        const closed = r() < Math.min(0.97, age / 40), est = 2000 * Math.ceil(r() * r() * 45), third = type === 'Collision' && r() < 0.7, cause = third ? 'Third party' : pick(CAUSES), police = third && r() < 0.35
        const h = pick([7, 8, 8, 9, 11, 13, 14, 16, 17, 17, 18, 18, 19, 20, 21])
        incidents.push({ id: 'i' + incidents.length, ref: '', incident_date: date, incident_time: `${String(h).padStart(2, '0')}:${pick(['00', '10', '20', '35', '45'])}`, city, route_id: r() < 0.94 ? pick(mine(routes)).id : null, ...((x) => ({ driver_name: x.name, driver_code: x.employee_id }))(pick(mine(drivers))), ...((n) => ({ fc_name: 'Sample F.C ' + n, fc_code: 'FC-' + (200 + n) }))(1 + Math.floor(r() * 9)), vehicle_no: pick(mine(vehicles)).number, location: pick(['Main terminal', 'Bus stop', 'Depot gate', 'Main road junction', 'Flyover exit']), type, severity: pick(['Minor', 'Minor', 'Minor', 'Moderate', 'Moderate', 'Major']), injuries: type === 'Passenger incident' && r() < 0.5 ? 1 : 0, third_party: third ? pick(['Car', 'Motorcycle', 'Rickshaw', 'Truck']) : '', police, police_ref: police && r() < 0.7 ? 'DEMO-' + (100 + k) : '', description: text[type], remarks: closed ? 'Checked by the depot.' : '', estimated_cost: r() < 0.88 ? est : null, actual_cost: closed ? Math.round((est * (0.7 + r() * 0.7)) / 500) * 500 : null, recovery: closed ? (third && r() < 0.7 ? Math.round((est * 0.6) / 500) * 500 : 0) : null, penalty: closed && cause === 'Driver error' ? 1000 : closed ? 0 : null, driver_guilty: closed ? (cause === 'Driver error' ? 'Yes' : 'No') : 'Pending', root_cause: closed ? cause : '', action_taken: closed ? 'Repaired at the depot and returned to service.' : '', status: closed ? 'Closed' : pick(['Reported', 'Verified', 'Investigation']), created_by: city === 'Karachi' ? 'supervisor' : 'editor', updated_at: '1' })
      }
    }
    incidents.sort((a, b) => a.incident_date.localeCompare(b.incident_date)).forEach((i, n) => { i.ref = `SND-${i.incident_date.slice(0, 4)}-${String(n + 1).padStart(5, '0')}` })
    return { routes, drivers, vehicles, incidents, cities, profiles, history: [], next: incidents.length + 1 }
  }
  let d
  try {
    d = JSON.parse(localStorage.getItem(KEY))
    const old = !d && JSON.parse(localStorage.getItem(OLD))
    if (old) { // carry over what was entered before names could be typed
      for (const i of old.incidents) { const x = old.drivers.find((y) => y.id === i.driver_id), v = old.vehicles.find((y) => y.id === i.vehicle_id); Object.assign(i, { driver_name: x?.name || 'Unknown', driver_code: x?.employee_id || '', vehicle_no: v?.number || 'Unknown', fc_name: '', fc_code: '', remarks: '' }) }
      d = old
    }
  } catch { /* private window */ }
  d ||= seed()
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* the demo still works until reload */ } }
  let me = null
  const copy = (x) => JSON.parse(JSON.stringify(x)), local = (l) => (me.role === 'supervisor' ? l.filter((x) => x.city === me.city) : l)
  return {
    user: async () => me && copy(me), watch: () => () => {},
    async signIn(id) { me = d.profiles.find((p) => p.id === id); if (!me.active) { me = null; throw new Error('This login is switched off.') } },
    async signOut() { me = null },
    lists: async () => copy({ cities: d.cities, routes: local(d.routes), drivers: local(d.drivers), vehicles: local(d.vehicles) }),
    incidents: async () => copy(d.incidents.filter((i) => can.see(me, i))),
    async save(f) {
      const row = clean(f, me), old = f.id && d.incidents.find((i) => i.id === f.id), stamp = new Date().toISOString()
      const log = (id, changes) => d.history.unshift({ id: d.history.length + 1, incident_id: id, at: stamp, by_name: me.full_name, changes })
      if (old) {
        const ch = {}; for (const k in row) if (row[k] !== old[k]) ch[k] = [old[k], row[k]]
        Object.assign(old, row, { updated_at: stamp }); if (Object.keys(ch).length) log(old.id, ch); keep(); return copy(old)
      }
      const n = { actual_cost: null, recovery: null, penalty: null, driver_guilty: 'Pending', root_cause: '', action_taken: '', ...row, status: 'Reported', id: 'n' + Date.now(), ref: `SND-${f.incident_date.slice(0, 4)}-${String(d.next++).padStart(5, '0')}`, created_by: me.id, updated_at: stamp }
      d.incidents.push(n); log(n.id, {}); keep(); return copy(n)
    },
    history: async (id) => copy(d.history.filter((h) => h.incident_id === id)),
    photos: async (id) => pics[id] || [],
    async addPhotos(id, files, kind) { for (const f of files) (pics[id] ||= []).push({ url: URL.createObjectURL(await shrink(f)), kind }) },
    profiles: async () => copy(d.profiles),
    async saveRow(table, { id, ...row }) {
      const l = d[table]
      if ((row.employee_id && l.some((x) => x.id !== id && x.employee_id === row.employee_id)) || (row.number && l.some((x) => x.id !== id && x.number === row.number)) || (row.code && l.some((x) => x.id !== id && x.city === row.city && x.code === row.code))) throw new Error('That one is already on the list.')
      if (id) Object.assign(l.find((x) => x.id === id), row); else l.push({ id: l.length + 1, active: true, ...row }); keep()
    },
    reset() { try { localStorage.removeItem(KEY) } catch { /* nothing stored */ } d = seed() },
  }
}
export const api = isDemo ? demo() : live()
