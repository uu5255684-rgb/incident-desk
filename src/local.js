// Everything kept on this computer, in the browser's own database (IndexedDB).
// Each change reads, edits and writes inside one transaction, so two open tabs cannot overwrite each other.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('incident-desk', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('data'); r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true }).createIndex('incident', 'incident') }
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result) }
  r.onerror = r.onblocked = () => no(new Error('This browser is not letting the app save. Private windows often do this; open the app in a normal window.'))
})
const full = (e) => new Error(e?.name === 'QuotaExceededError' ? 'There is no space left on this computer for the app. Download a backup, then free some space.' : 'This could not be saved: ' + (e?.message || 'unknown reason'))
const blank = () => ({
  cities: ['Karachi', 'Hyderabad', 'Sukkur', 'Larkana', 'Mirpur Khas', 'Nawabshah'].map((name) => ({ name, active: true })), routes: [], drivers: [], vehicles: [], incidents: [], history: [], next: 1, changed: 0, backup: null,
  profiles: ['Admin', 'Editor', 'Supervisor', 'Viewer'].map((n) => ({ id: n.toLowerCase(), email: 'on this computer', full_name: n, role: n.toLowerCase(), city: n === 'Supervisor' ? 'Karachi' : null, active: true })),
})
async function run(mode, work) {
  const db = await open()
  return new Promise((ok, no) => {
    const t = db.transaction(['data', 'photos'], mode), data = t.objectStore('data'), photos = t.objectStore('photos'), get = data.get('all'); let out, stop
    get.onsuccess = () => { try { const d = get.result || blank(); out = work(d, photos); if (mode === 'readwrite') data.put(d, 'all') } catch (e) { stop = e; t.abort() } }
    t.oncomplete = () => { db.close(); ok(out) }
    t.onabort = t.onerror = () => { db.close(); no(stop || full(t.error)) }
  })
}
export const read = (work) => run('readonly', work)
export const write = (work) => run('readwrite', (d, p) => { d.changed = (d.changed || 0) + 1; return work(d, p) })
export async function photosOf(incident) {
  const box = {}
  await run('readonly', (_, p) => { const r = incident ? p.index('incident').getAll(incident) : p.getAll(); r.onsuccess = () => { box.list = r.result } })
  return box.list
}

const toText = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob) })
const toBlob = (text) => { const b = atob(text.slice(text.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }) }
export async function backupFile() {
  const data = await read((d) => d), photos = []
  for (const p of await photosOf()) photos.push({ incident: p.incident, kind: p.kind, image: await toText(p.blob) })
  return new Blob([JSON.stringify({ app: 'incident-desk', version: 1, made: new Date().toISOString(), data, photos })], { type: 'application/json' })
}
export const markBackup = () => run('readwrite', (d) => { d.changed = 0; d.backup = new Date().toISOString() })
export async function readBackup(file) {
  let b; try { b = JSON.parse(await file.text()) } catch { /* handled below */ }
  if (b?.app !== 'incident-desk' || !Array.isArray(b.data?.incidents) || !Array.isArray(b.data?.profiles) || !Array.isArray(b.photos)) throw new Error('This is not an Incident Desk backup file. Nothing was changed.')
  return b
}
export async function restore(b) {
  const photos = b.photos.map((p) => ({ incident: p.incident, kind: p.kind === 'recovery' ? 'recovery' : 'incident', blob: toBlob(p.image) }))
  await run('readwrite', (d, store) => { for (const k in d) delete d[k]; Object.assign(d, blank(), b.data, { changed: 0, backup: b.made }); store.clear(); photos.forEach((p) => store.add(p)) })
}
export const erase = () => run('readwrite', (d, store) => { const keep = d.profiles; for (const k in d) delete d[k]; Object.assign(d, blank(), { profiles: keep }); store.clear() })
