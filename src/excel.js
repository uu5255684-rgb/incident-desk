// Excel files with the photos inside them: one incident as a report, or many as a table with a summary.
import { api } from './api'
import { config, isOpen, monthName, niceDate, weekName, weeksOf } from './model'

const RED = '#b3161f', PALE = '#f7e3e1', DPI = 96, MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const MONEY = ['estimated_cost', 'actual_cost', 'recovery', 'penalty']
const PHOTOS = 'photos', PROOF = 'proof' // where the picture columns go
const COLS = [['Incident', 'ref', 17], ['Date', 'incident_date', 12], ['Time', 'incident_time', 8], ['City', 'city', 14], ['Route', 'route', 20], ['Driver name', 'driver_name', 22], ['Driver ID', 'driver_code', 13], ['F.C name', 'fc_name', 20], ['F.C ID', 'fc_code', 12], ['Bus number', 'vehicle_no', 13], ['Location', 'location', 26], ['Type', 'type', 18], ['Severity', 'severity', 11], ['Description', 'description', 46], ['Remarks', 'remarks', 34], PHOTOS, ['Injured', 'injuries', 9], ['Third party', 'third_party', 16], ['Police', 'police', 8], ['Police report', 'police_ref', 14], ['Estimated damage cost', 'estimated_cost', 23], ['Damage cost', 'actual_cost', 14], ['Recovery', 'recovery', 12], PROOF, ['Penalty', 'penalty', 11], ['Driver guilty', 'driver_guilty', 14], ['Root cause', 'root_cause', 16], ['Action taken', 'action_taken', 40], ['Status', 'status', 14]]

const cell = (i, k) => {
  const v = i[k], look = { alignVertical: 'top', align: 'left', wrap: true }
  if (k === 'incident_date') return { value: new Date(v + 'T00:00:00Z'), type: Date, format: 'dd-mm-yyyy', ...look }
  if (k === 'police') return { value: v ? 'Yes' : 'No', ...look }
  if (v === '' || v == null) return null
  return { value: k === 'incident_time' ? v.slice(0, 5) : v, ...look, ...(MONEY.includes(k) ? { format: '#,##0', align: 'right' } : {}) }
}
const lines = (text, width) => String(text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / width)), 0)

// Each picture keeps `sharp` pixels, so it can be enlarged in Excel, and is shown inside w × h.
async function picture(blob, sharp, w, h) {
  const img = await createImageBitmap(blob), k = Math.min(1, sharp / Math.max(img.width, img.height)), fit = Math.min(w / img.width, h / img.height)
  let content = blob
  if (k < 1) {
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    content = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.8))
  }
  const out = { content, contentType: 'image/jpeg', width: Math.round(img.width * fit), height: Math.round(img.height * fit), dpi: DPI }
  img.close(); return out
}
async function picturesOf(i, size) {
  const out = { incident: [], recovery: [], lost: 0 }
  let files; try { files = await api.photoFiles(i.id) } catch { out.lost++; return out }
  for (const p of files) try { out[p.kind === 'recovery' ? 'recovery' : 'incident'].push(await picture(p.blob, ...size)) } catch { out.lost++ }
  return out
}
// print: reports are one page wide, the long table is three pages wide and sideways
const toPrint = (wide) => ({ files: { transform: {
  'xl/worksheets/sheet{id}.xml': { transform: (xml, sheet) => { // the order of these parts is fixed by the file format
    const side = wide(sheet), setup = `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${side ? 'landscape' : 'portrait'}" fitToWidth="${side ? 3 : 1}" fitToHeight="0"/>`
    return xml.replace(/(<worksheet[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>').replace(/(<drawing |<\/worksheet>)/, setup + '$1')
  } } } } })
async function send(sheets, name) {
  const { default: write } = await import('write-excel-file/browser')
  const blob = await write(sheets, { fontFamily: 'Calibri', fontSize: 11, features: [toPrint((o) => o.sheet === 'Incidents')] }).toBlob(), url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: MIME })), a = document.createElement('a')
  a.href = url; a.download = name + '.xlsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000)
}
const band = (value, n) => [{ value, columnSpan: n, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: RED, height: 21, alignVertical: 'center' }, ...Array(n - 1).fill(null)]
const title = (value, n) => [{ value, columnSpan: n, fontWeight: 'bold', fontSize: 18, height: 30, alignVertical: 'center' }, ...Array(n - 1).fill(null)]
const who = `${config.organisation}, ${config.region}`

// one incident, as a page to print or send
export async function incidentExcel(i) {
  const pics = await picturesOf(i, [1400, 345, 250]), images = [], data = []
  const label = (value) => ({ value,  fontWeight: 'bold', backgroundColor: PALE, alignVertical: 'top', wrap: true })
  const val = (k) => cell(i, k) && { ...cell(i, k), align: 'left' } || { value: MONEY.includes(k) ? 'Pending' : 'Not given', textColor: '#6b5c58', alignVertical: 'top' }
  const pair = (a, b) => data.push([label(a[0]), val(a[1]), ...(b ? [label(b[0]), val(b[1])] : [null, null])])
  const long = (l, k) => { const v = val(k); data.push([{ ...label(l), height: 6 + 15 * lines(v.value, 74) }, { ...v, wrap: true, columnSpan: 3 }, null, null]) }
  data.push(title(`Incident report ${i.ref}`, 4), [{ value: who, columnSpan: 4 }, null, null, null], [])
  data.push(band('When and where', 4)); pair(['Date', 'incident_date'], ['Time', 'incident_time']); pair(['City', 'city'], ['Route', 'route']); long('Location', 'location')
  data.push([], band('Driver, F.C and bus', 4)); pair(['Driver name', 'driver_name'], ['Driver ID', 'driver_code']); pair(['F.C name', 'fc_name'], ['F.C ID', 'fc_code']); pair(['Bus number', 'vehicle_no'])
  data.push([], band('What happened', 4)); pair(['Type', 'type'], ['Severity', 'severity']); long('Description', 'description'); long('Remarks', 'remarks'); pair(['People injured', 'injuries'], ['Third party', 'third_party']); pair(['Police called', 'police'], ['Police report', 'police_ref'])
  data.push([], band('Damage and recovery, in rupees', 4)); pair(['Estimated damage cost', 'estimated_cost'], ['Damage cost', 'actual_cost']); pair(['Recovery', 'recovery'], ['Penalty', 'penalty'])
  data.push([], band('Investigation', 4)); pair(['Status', 'status'], ['Driver guilty', 'driver_guilty']); pair(['Root cause', 'root_cause']); long('Action taken', 'action_taken')
  for (const [name, list] of [['Photos', pics.incident], ['Recovery evidence', pics.recovery]]) {
    data.push([], band(name, 4))
    if (!list.length) data.push([{ value: 'None added', textColor: '#6b5c58' }])
    list.forEach((p, n) => { if (n % 2 === 0) data.push([{ value: '', height: 198 }, null, null, null]); images.push({ ...p, anchor: { row: data.length, column: n % 2 ? 3 : 1 }, offsetX: 6, offsetY: 7, title: `${name} ${n + 1}`, description: `${name} ${n + 1} of ${i.ref}` }) })
  }
  for (const r of data) { if (!r.length) r.push({ value: '', height: 10 }); else if (r[0].height == null) r[0] = { ...r[0], height: 18 } }
  await send([{ data, sheet: 'Incident report', columns: [22, 28, 22, 28].map((width) => ({ width })), images, showGridLines: false }], i.ref)
  return pics.lost
}

const sum = (l, k) => l.reduce((a, i) => a + (Number(i[k]) || 0), 0)
function summary(all, { name, by, month }) {
  const list = all.filter((i) => i.status !== 'Cancelled'), W = 6
  const heads = ['', 'Incidents', 'People injured', 'Damage cost', 'Recovery', 'Still open'], bold = { fontWeight: 'bold', backgroundColor: PALE }
  const line = (value, l, o = {}) => [{ value, ...o }, { value: l.length, ...o }, { value: sum(l, 'injuries'), ...o }, { value: sum(l, 'actual_cost'), format: '#,##0', ...o }, { value: sum(l, 'recovery'), format: '#,##0', ...o }, { value: l.filter(isOpen).length, ...o }]
  const block = (head, groups) => [[], band(head, W), heads.map((value) => (value ? { value, align: 'right', ...bold } : { value, ...bold })), ...groups.map(([n, l]) => line(n, l)), line('Total', list, bold)]
  const group = (f) => { const m = new Map(); for (const i of list) { const k = f(i); m.set(k, [...(m.get(k) || []), i]) } return [...m] }
  const time = by === 'month' ? ['Week by week', weeksOf(month).map((w, n) => [weekName(w, n), list.filter((i) => i.incident_date >= w[0] && i.incident_date <= w[1])])]
    : by === 'none' ? ['Month by month', group((i) => i.incident_date.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0])).map(([m, l]) => [monthName(m), l])] : null
  const days = by === 'month' || by === 'week' ? ['Day by day', group((i) => i.incident_date).sort((a, b) => a[0].localeCompare(b[0])).map(([d, l]) => [niceDate(d), l])] : null
  const most = (g) => g.sort((a, b) => b[1].length - a[1].length)
  const pending = list.filter((i) => i.actual_cost == null).length, off = all.length - list.length
  return [title(`Incidents, ${name}`, W), [{ value: who, columnSpan: W }, ...Array(W - 1).fill(null)],
    ...[pending && `Damage cost is still pending for ${pending} of ${list.length}, so the damage total is not final.`, off && `${off} cancelled ${off === 1 ? 'incident is' : 'incidents are'} in the Incidents sheet but not counted here.`].filter(Boolean).map((value) => [{ value, columnSpan: W }, ...Array(W - 1).fill(null)]),
    ...(time ? block(...time) : []), ...(days ? block(...days) : []), ...block('By city', most(group((i) => i.city))), ...block('By type', most(group((i) => i.type)))]
}
// many incidents: { name, file, by: 'month' | 'week' | 'day' | 'none', month }
export async function listExcel(list, period, step) {
  const rows = [...list].sort((a, b) => (a.incident_date + a.incident_time).localeCompare(b.incident_date + b.incident_time)), pics = []
  for (const i of rows) { step?.(pics.length + 1, rows.length); pics.push(await picturesOf(i, [800, 150, 112])) }
  const most = (k) => Math.max(0, ...pics.map((p) => p[k].length)), slots = (name, kind) => Array.from({ length: most(kind) }, (_, n) => [most(kind) > 1 ? `${name} ${n + 1}` : name, null, 22, kind, n])
  const cols = COLS.flatMap((c) => (c === PHOTOS ? slots('Photo', 'incident') : c === PROOF ? slots('Recovery evidence', 'recovery') : [c])), images = []
  const data = [cols.map(([value]) => ({ value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: RED, height: 22, alignVertical: 'center' }))]
  rows.forEach((i, r) => {
    const tall = 5 + 15 * Math.max(lines(i.description, 42), lines(i.remarks, 30), lines(i.action_taken, 36), lines(i.location, 23)), any = pics[r].incident.length + pics[r].recovery.length
    data.push(cols.map(([, k], c) => ({ ...((k && cell(i, k)) || { value: '' }), bottomBorderColor: '#dfd5cf', bottomBorderStyle: 'thin', ...(c ? {} : { height: Math.min(400, Math.max(any ? 92 : 20, tall)) }) })))
    cols.forEach(([head, , , kind, n], c) => { const p = kind && pics[r][kind][n]; if (p) images.push({ ...p, anchor: { row: r + 2, column: c + 1 }, offsetX: 4, offsetY: 5, title: `${i.ref}, ${head}`, description: `${head} of ${i.ref}` }) })
  })
  await send([{ data, sheet: 'Incidents', columns: cols.map((c) => ({ width: c[2] })), stickyRowsCount: 1, stickyColumnsCount: 1, images },
    { data: summary(rows, period), sheet: 'Summary', columns: [30, 12, 16, 16, 14, 12].map((width) => ({ width })), showGridLines: false }], period.file)
  return pics.reduce((n, p) => n + p.lost, 0)
}
// recoveries and penalties: the totals, then the incidents behind them
export async function moneyExcel({ title: name, what, tables, heads, total, pending, list, file }) {
  const W = 5, data = [title(name, W), [{ value: what.join(', '), columnSpan: W, fontWeight: 'bold' }, ...Array(W - 1).fill(null)], [{ value: who, columnSpan: W }, ...Array(W - 1).fill(null)]]
  const note = (value) => data.push([{ value, columnSpan: W, textColor: '#6b5c58' }, ...Array(W - 1).fill(null)])
  note('Amounts are counted in the month the incident happened. Cancelled incidents are left out.')
  if (pending) note(`Damage cost is still pending for ${pending} of ${total.n}, so the damage total is not final.`)
  const bold = { fontWeight: 'bold', backgroundColor: PALE }, money = { format: '#,##0' }
  const line = (r, o = {}) => [{ value: r.name, ...o }, { value: r.n, ...o }, ...[r.damage, r.recovery, r.penalty].map((value) => (value == null ? { value: 'Pending', align: 'right', ...o } : { value, ...money, ...o }))]
  for (const t of tables) data.push([], band(t.title, W), [{ value: t.first, ...bold }, ...heads.map((value) => ({ value, align: 'right', ...bold }))], ...t.rows.map((r) => line(r)), line({ ...total, name: 'Total' }, bold))
  const keys = ['ref', 'incident_date', 'city', 'driver_name', 'driver_code', 'vehicle_no', 'type', 'actual_cost', 'recovery', 'penalty', 'driver_guilty', 'status'], cols = keys.map((k) => COLS.find((c) => c[1] === k))
  const rows = [...list].reverse(), sheet = [cols.map(([value]) => ({ value, fontWeight: 'bold', textColor: '#ffffff', backgroundColor: RED, height: 22, alignVertical: 'center' })), ...rows.map((i) => cols.map(([, k]) => cell(i, k)))]
  await send([{ data, sheet: 'Totals', columns: [34, 12, 16, 16, 16].map((width) => ({ width })), showGridLines: false }, { data: sheet, sheet: 'Incidents', columns: cols.map((c) => ({ width: c[2] })), stickyRowsCount: 1 }], file)
}
