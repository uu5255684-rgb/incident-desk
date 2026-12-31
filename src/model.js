export const config = { organisation: 'Peoples Bus Service', region: 'Sindh', pilot: true, supabaseUrl: '', supabaseKey: '', ...window.APP_CONFIG }
export const TYPES = ['Collision', 'Scratch', 'Glass damage', 'Breakdown', 'Passenger incident', 'Other']
export const SEVERITIES = ['Minor', 'Moderate', 'Major', 'Critical']
export const STATUSES = ['Reported', 'Verified', 'Investigation', 'Closed', 'Cancelled']
export const CAUSES = ['Driver error', 'Third party', 'Road condition', 'Vehicle fault', 'Other']
export const ROLES = { admin: 'Admin', editor: 'Editor', supervisor: 'Supervisor', viewer: 'Viewer' }

const pad = (n) => String(n).padStart(2, '0')
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const at = (s) => { const [y, m, d = 1] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const shiftMonth = (m, n) => { const d = at(m); d.setMonth(d.getMonth() + n); return localDate(d).slice(0, 7) }
export const monthName = (m, o = { month: 'long', year: 'numeric' }) => at(m).toLocaleDateString('en-GB', o)
export const niceDate = (s) => at(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export const daysSince = (s) => Math.round((at(localDate()) - at(s)) / 864e5)
export const shiftDay = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return localDate(d) }
export const longDate = (s) => at(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
// the month as calendar weeks, Monday first, with null for the empty corners
export const calendar = (m) => { const d = at(m), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return [...Array((d.getDay() + 6) % 7).fill(null), ...Array.from({ length: n }, (_, i) => `${m}-${pad(i + 1)}`)] }
// the same weeks as the calendar's rows, cut at the ends of the month so that the weeks add up to the month
export const weeksOf = (m) => { const c = calendar(m), out = []; for (let i = 0; i < c.length; i += 7) { const w = c.slice(i, i + 7).filter(Boolean); out.push([w[0], w[w.length - 1]]) } return out }
export const weekName = ([a, b], n) => `Week ${n + 1}: ${a === b ? '' : Number(a.slice(8)) + '–'}${Number(b.slice(8))} ${monthName(b, { month: 'short' })}`
export const rs = (n) => 'Rs ' + Math.round(n).toLocaleString('en-PK')
export const isOpen = (i) => !['Closed', 'Cancelled'].includes(i.status)

export const can = {
  add: (u) => ['admin', 'editor', 'supervisor'].includes(u.role),
  judge: (u) => ['admin', 'editor'].includes(u.role),
  edit: (u, i) => ['admin', 'editor'].includes(u.role) || (u.role === 'supervisor' && i.created_by === u.id && i.status === 'Reported'),
  admin: (u) => u.role === 'admin',
  see: (u, i) => u.role !== 'supervisor' || i.city === u.city || i.created_by === u.id,
}

export function problems(f, user) {
  const e = {}
  for (const k of ['incident_date', 'incident_time', 'city', 'type', 'severity']) if (!f[k]) e[k] = 'Please fill this in'
  for (const k of ['driver_name', 'vehicle_no', 'location', 'description']) if (!f[k]?.trim()) e[k] = 'Please fill this in'
  if (f.incident_date > localDate()) e.incident_date = 'This date is in the future'
  for (const k of ['estimated_cost', 'actual_cost', 'recovery', 'penalty', 'injuries']) if (f[k] !== '' && f[k] != null && !(Number(f[k]) >= 0)) e[k] = 'Enter a number, 0 or more'
  if (can.judge(user) && f.status === 'Closed') {
    if (f.actual_cost === '' || f.actual_cost == null) e.actual_cost = 'Needed before closing'
    if (f.driver_guilty === 'Pending') e.driver_guilty = 'Decide this before closing'
    if (!f.action_taken?.trim()) e.action_taken = 'Needed before closing'
  }
  return e
}

// EVP 3767, evp3767 and EVP-3767 become one ID
export const tidyCode = (t) => (t || '').trim().toUpperCase().replace(/^([A-Z]+)[\s-]*(\d+)$/, '$1-$2')
export const driverKey = (i) => i.driver_code || i.driver_name.trim().toLowerCase()
const sum = (l, k) => l.reduce((a, i) => a + (Number(i[k]) || 0), 0)
const count = (l, f) => { const m = new Map(); for (const i of l) { const k = f(i); if (k) m.set(k, (m.get(k) || 0) + 1) } return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(b[0])) }
const totals = (l) => {
  const known = l.filter((i) => i.actual_cost != null)
  return { n: l.length, open: l.filter(isOpen).length, damage: sum(known, 'actual_cost'), known: known.length, recovery: sum(l, 'recovery'), rate: sum(known, 'actual_cost') ? sum(known, 'recovery') / sum(known, 'actual_cost') : null, injuries: sum(l, 'injuries') }
}
export function analyse(all, period, city) { // period is a month (2026-12) or one day (2026-12-01)
  const day1 = period.length > 7, month = period.slice(0, 7)
  const live = all.filter((i) => i.status !== 'Cancelled' && (!city || i.city === city)), today = localDate(), now = !day1 && month === today.slice(0, 7)
  const list = live.filter((i) => i.incident_date.startsWith(period)), pm = day1 ? shiftDay(period, -1) : shiftMonth(month, -1), day = today.slice(8)
  // a month still running is compared with the same days of the month before
  const prev = live.filter((i) => i.incident_date.startsWith(pm) && (!now || i.incident_date.slice(8) <= day))
  const hours = Array.from({ length: 8 }, (_, h) => [`${pad(h * 3)}–${pad(h * 3 + 3)}`, list.filter((i) => Math.floor(+i.incident_time.slice(0, 2) / 3) === h).length])
  const repeat = (f) => count(list, f).filter((x) => x[1] > 1)
  return {
    list, now: totals(list), prev: totals(prev), byDay: count(live.filter((i) => i.incident_date.startsWith(month)), (i) => i.incident_date),
    prevLabel: day1 ? 'the day before' : now ? `1–${+day} ${monthName(pm, { month: 'short' })}` : monthName(pm, { month: 'long' }),
    cities: count(list, (i) => i.city), types: count(list, (i) => i.type), routes: count(list, (i) => i.route && `${i.city}, ${i.route}`).slice(0, 6), hours, causes: count(list, (i) => i.root_cause || 'Not decided yet'),
    drivers: repeat(driverKey), vehicles: repeat((i) => i.vehicle_no),
    trend: Array.from({ length: 12 }, (_, n) => shiftMonth(month, n - 11)).map((m) => [m, live.filter((i) => i.incident_date.startsWith(m)).length]),
    overdue: live.filter((i) => isOpen(i) && daysSince(i.incident_date) > 15).sort((a, b) => a.incident_date.localeCompare(b.incident_date)),
    gaps: [['Damage cost still pending', list.filter((i) => i.actual_cost == null).length], ['Driver guilty not decided', list.filter((i) => i.driver_guilty === 'Pending').length], ['No driver ID', list.filter((i) => !i.driver_code).length], ['No route chosen', list.filter((i) => !i.route).length], ['Police called, no report number', list.filter((i) => i.police && !i.police_ref).length]].filter((g) => g[1]),
  }
}

export const sumOf = sum
// evp 3767 finds EVP-3767
export const squash = (t) => String(t || '').toLowerCase().replace(/[\s-]+/g, '')
export const cost = (n) => (n == null ? 'Pending' : rs(n))
