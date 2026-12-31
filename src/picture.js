// The recoveries report as a PNG, to send or paste. Drivers are named in it only when one was searched for.
import { cost, niceDate, localDate, rs } from './model'
export async function moneyPicture({ title, what, org, heads, tables, total, pending, file }) {
  const W = 1200, P = 56, H = 46, F = "'Archivo Variable', Arial, sans-serif", named = what.some((w) => w.startsWith('Driver search'))
  await document.fonts.load(`700 20px 'Archivo Variable'`)
  const parts = tables.filter((t) => !t.people || named).map((t) => ({ ...t, rows: t.rows.slice(0, 40), left: t.rows.length - 40 }))
  const c = document.createElement('canvas'), g = c.getContext('2d')
  const wrap = (text, font, w) => { g.font = font; const out = ['']; for (const x of text.split(' ')) { const t = (out.at(-1) + ' ' + x).trim(); if (g.measureText(t).width > w && out.at(-1)) out.push(x); else out[out.length - 1] = t } return out }
  const sub = wrap(what.join('  |  '), `600 24px ${F}`, W - 2 * P), top = 122 + sub.length * 32 + 24
  const tall = (t) => 62 + H * (t.rows.length + 1 + (t.rows.length > 1)) + (t.left > 0 ? 34 : 0) + 26
  c.width = W * 2; c.height = 2 * (top + 134 + parts.reduce((n, t) => n + tall(t), 0) + 64); g.scale(2, 2)
  const text = (s, x, y, size, weight, color, align = 'left', max) => { g.font = `${weight} ${size}px ${F}`; g.fillStyle = color; g.textAlign = align; if (max) while (g.measureText(s).width > max && s.length > 2) s = s.slice(0, -2) + '…'; g.fillText(s, x, y) }
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height); g.fillStyle = '#b3161f'; g.fillRect(0, 0, W, top)
  text(org, P, 50, 20, 600, '#ffdcd8'); text(title, P, 100, 42, 800, '#fff'); sub.forEach((s, n) => text(s, P, 144 + n * 32, 24, 600, '#fff'))
  const boxes = [['Recovery', rs(total.recovery)], ['Penalty', rs(total.penalty)], ['Damage cost', cost(total.damage)], ['Incidents', String(total.n)]]
  boxes.forEach(([l, v], n) => { const x = P + n * 272; text(l, x, top + 46, 19, 500, '#6b5c58'); text(v, x, top + 84, 32, 760, '#231a19', 'left', 260) })
  if (pending) text(`Pending for ${pending} of ${total.n}`, P + 544, top + 110, 17, 500, '#6b5c58')
  const X = [580, 760, 950, W - P - 14]; let y = top + 134
  for (const t of parts) {
    text(t.title, P, y + 34, 25, 750, '#231a19'); y += 54
    const row = (cells, weight, fill) => { if (fill) { g.fillStyle = fill; g.fillRect(P, y, W - 2 * P, H) } cells.forEach((v, n) => text(v, n ? X[n - 1] : P + 14, y + 30, 20, n ? weight : Math.max(600, weight), '#231a19', n ? 'right' : 'left', n ? 0 : 400)); g.fillStyle = '#dfd5cf'; g.fillRect(P, y + H - 1, W - 2 * P, 1); y += H }
    const cells = (r) => [r.name, String(r.n), cost(r.damage), rs(r.recovery), rs(r.penalty)]
    row([t.first, ...heads], 700, '#f7e3e1'); t.rows.forEach((r) => row(cells(r), 500)); if (t.rows.length > 1) row(cells(total), 750, '#f3eeea')
    if (t.left > 0) { text(`${t.left} more in the Excel file, counted in the total`, P, y + 24, 17, 500, '#6b5c58'); y += 34 }
    y += 34
  }
  text(`Counted by incident date. Made ${niceDate(localDate())}.`, P, c.height / 2 - 28, 17, 500, '#6b5c58')
  const blob = await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('the picture is too large'))), 'image/png'))
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = file + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000)
}
