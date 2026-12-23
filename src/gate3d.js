// The sign-in scene: Sindh as a 3D map, with a red city bus driving a loop through its cities.
// Everything is modelled and painted here. Map outlines: Natural Earth (public domain).
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import geo from './sindh.json'

export const CITIES = [['Karachi', 67.03, 24.93], ['Hyderabad', 68.36, 25.39], ['Mirpur Khas', 69.01, 25.53], ['Nawabshah', 68.41, 26.24], ['Sukkur', 68.86, 27.7], ['Larkana', 68.21, 27.56]]
const SIDE = { Karachi: -26, Hyderabad: -88, 'Mirpur Khas': -12, Nawabshah: -50, Sukkur: -12, Larkana: -88 } // keeps neighbouring labels apart
const LOOP = [[67.03, 24.93], [67.42, 24.86], [67.9, 24.85], [68.2, 25.08], [68.36, 25.39], [68.68, 25.42], [69.01, 25.53], [68.93, 25.87], [68.62, 26.02], [68.41, 26.24], [68.42, 26.75], [68.66, 27.25], [68.9, 27.55], [68.86, 27.7], [68.56, 27.74], [68.21, 27.56], [67.98, 27.15], [67.78, 26.73], [67.86, 26.3], [67.95, 25.85], [67.72, 25.5], [67.3, 25.25]]
const X = (lon) => (lon - 68.9) * 27, N = (lat) => (lat - 26.1) * 30 // north is up on the map, -z in the scene
const TOP = 1.3, S = 0.42
let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')] }
const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }
const inside = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) r = !r } return r }
const near = (line, x, y) => { let m = 1e9; for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], [c, d] = line[i], l = (c - a) ** 2 + (d - b) ** 2 || 1e-6, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)); m = Math.min(m, Math.hypot(x - a - t * (c - a), y - b - t * (d - b))) } return m }

const sindh = geo.sindh.map(([a, b]) => [X(a), N(b)]), rivers = geo.indus.map((l) => l.map(([a, b]) => [X(a), N(b)])), indus = rivers[0]
const xs = sindh.map((p) => p[0]), ys = sindh.map((p) => p[1]), box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }

function paintSindh() {
  const W = 2048, H = Math.round((W * box.h) / box.w), [c, g] = cv(W, H), k = W / box.w, px = (x) => (x - box.x) * k, py = (y) => H - (y - box.y) * k
  const path = (l) => { g.beginPath(); l.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](px(x), py(y))) }
  const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, '#a98a63'); l.addColorStop(0.3, '#c2a873'); l.addColorStop(0.7, '#d9bd84'); l.addColorStop(1, '#e2c58c')
  g.fillStyle = l; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'
  for (const [w, a, col] of [[520, 0.16, '#7f9a4a'], [400, 0.24, '#739548'], [290, 0.34, '#628c40'], [180, 0.4, '#57853c']]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; path(indus); g.stroke() }
  g.globalAlpha = 1
  for (let i = 0; i < 9000; i++) { // fields along the river, dunes in the Thar, stones in the west
    const x = box.x + rnd() * box.w, y = box.y + rnd() * box.h, d = near(indus, x, y)
    g.save(); g.translate(px(x), py(y)); g.rotate(Math.floor(x / 9) * 0.7)
    if (d < 16) { g.globalAlpha = 0.34; g.fillStyle = ['#4d7d33', '#8fa94d', '#b9b55b', '#6d9440', '#3f6f33'][i % 5]; g.fillRect(0, 0, 8 + rnd() * 20, 6 + rnd() * 14) }
    else if (x > 8) { g.globalAlpha = 0.25; g.strokeStyle = i % 2 ? '#f3dca6' : '#b98f55'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 9 + rnd() * 14, 0.3, 2.4); g.stroke() }
    else { g.globalAlpha = 0.25; g.fillStyle = i % 2 ? '#846a4b' : '#d2b98d'; g.fillRect(0, 0, 3 + rnd() * 8, 3 + rnd() * 5) }
    g.restore()
  }
  for (const [w, col] of [[42, '#8fa86a'], [30, '#3f8b9c'], [20, '#57aabb']]) { g.strokeStyle = col; for (const r of rivers) { g.lineWidth = r === indus ? w : w * 0.4; path(r); g.stroke() } }
  const t = tex(c); t.repeat.set(1 / box.w, 1 / box.h); t.offset.set(-box.x / box.w, -box.y / box.h); return t
}
function paintAround() { // sea and the neighbouring land, kept quiet so Sindh stands out
  const W = 2048, [c, g] = cv(W, W), px = (a) => ((a - 60) / 18) * W, py = (b) => ((34 - b) / 16) * W
  g.fillStyle = '#4a9fae'; g.fillRect(0, 0, W, W)
  const ring = (l) => { g.beginPath(); l.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](px(a), py(b))); g.closePath() }
  for (const [w, col] of [[60, '#5aafb9'], [28, '#7cc3c4'], [10, '#b9ddd2']]) { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; for (const l of geo.land) { ring(l); g.stroke() } }
  g.fillStyle = '#cdbf9f'; for (const l of geo.land) { ring(l); g.fill() }
  for (let i = 0; i < 7000; i++) { const a = 60 + rnd() * 18, b = 18 + rnd() * 16; if (!geo.land.some((l) => inside(l, a, b))) continue; g.globalAlpha = 0.18; g.fillStyle = i % 2 ? '#b3a17d' : '#dfd3b4'; g.fillRect(px(a), py(b), 3 + rnd() * 9, 3 + rnd() * 6) }
  g.globalAlpha = 1; return tex(c)
}
function roadTexture() {
  const [c, g] = cv(256, 512); g.fillStyle = '#3b3a3d'; g.fillRect(0, 0, 256, 512)
  for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? '#454448' : '#323134'; g.fillRect(rnd() * 256, rnd() * 512, 2, 2) }
  g.fillStyle = '#c9b48a'; g.fillRect(0, 0, 14, 512); g.fillRect(242, 0, 14, 512); g.fillStyle = '#f4efe4'; g.fillRect(22, 0, 6, 512); g.fillRect(228, 0, 6, 512); g.fillStyle = '#ffd35c'; g.fillRect(124, 60, 8, 260)
  const t = tex(c); t.wrapT = THREE.RepeatWrapping; return t
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill() }
function glass(g, x, y, w, h, r = 8) { const l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, '#8fb4c4'); l.addColorStop(0.28, '#3d5561'); l.addColorStop(1, '#10181c'); g.fillStyle = l; rr(g, x, y, w, h, r); g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip(); g.fillStyle = '#ffffff24'; g.beginPath(); g.moveTo(x + w * 0.55, y); g.lineTo(x + w * 0.85, y); g.lineTo(x + w * 0.4, y + h); g.lineTo(x + w * 0.1, y + h); g.fill(); g.restore() }
function side(org, doors) {
  const [c, g] = cv(2048, 440), l = g.createLinearGradient(0, 0, 0, 440); l.addColorStop(0, '#d3202c'); l.addColorStop(1, '#a9121d'); g.fillStyle = l; g.fillRect(0, 0, 2048, 440)
  // pale ribbons rising towards the back
  g.lineCap = 'round'; for (const [w, o, col] of [[26, 0, '#f6ded8'], [12, 34, '#e9837f'], [7, 56, '#f6ded8']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(-40, 300 + o); g.bezierCurveTo(260, 300 + o, 420, 404 + o * 0.4, 900, 408 + o * 0.4); g.stroke() }
  g.fillStyle = '#0d0e11'; rr(g, 24, 40, 2000, 222, 30)
  const n = 10, w = 184
  for (let i = 0; i < n; i++) {
    const x = 42 + i * 197, door = doors && (i === 4 || i === 8)
    if (door) { g.fillStyle = '#0d0e11'; rr(g, x - 8, 40, w + 16, 388, 16); glass(g, x + 4, 58, w / 2 - 8, 352); glass(g, x + w / 2 + 4, 58, w / 2 - 8, 352); g.fillStyle = '#ffce3d'; g.fillRect(x + w / 2 - 14, 190, 6, 110); g.fillRect(x + w / 2 + 8, 190, 6, 110) }
    else { glass(g, x, 56, w, 188, 12); g.fillStyle = '#0b0d0faa'; for (let p = 0; p < 2; p++) if ((i * 5 + p * 3) % 4) { const q = x + 48 + p * 82; g.beginPath(); g.arc(q, 166, 19, 0, 7); g.fill(); rr(g, q - 32, 186, 64, 58, 18) } }
  }
  g.fillStyle = '#fff'; g.textAlign = 'center'; let f = 60; do g.font = `760 ${--f}px "Archivo Variable"`; while (g.measureText(org).width > (doors ? 440 : 640)); g.fillText(org, doors ? 1258 : 1080, 340)
  return tex(c)
}
function face(back) {
  const [c, g] = cv(512, 560); g.fillStyle = back ? '#b3161f' : '#c71c28'; g.fillRect(0, 0, 512, 560)
  g.fillStyle = '#0d0e11'; rr(g, 18, 16, 476, back ? 250 : 372, 44)
  if (back) { glass(g, 60, 84, 392, 160, 18); g.fillStyle = '#7d0d15'; for (let y = 300; y < 420; y += 20) g.fillRect(110, y, 292, 9); g.fillStyle = '#ff3b30'; rr(g, 26, 330, 48, 120, 14); rr(g, 438, 330, 48, 120, 14); g.fillStyle = '#ffae2b'; rr(g, 26, 460, 48, 32, 10); rr(g, 438, 460, 48, 32, 10) }
  else {
    glass(g, 36, 112, 440, 262, 30); g.fillStyle = '#0a0c0e'; g.beginPath(); g.arc(360, 256, 26, 0, 7); g.fill(); rr(g, 316, 284, 88, 90, 28)
    g.strokeStyle = '#0d0e11'; g.lineWidth = 6; for (const x of [150, 330]) { g.beginPath(); g.moveTo(x, 372); g.lineTo(x - 88, 300); g.stroke() }
    g.fillStyle = '#17181b'; rr(g, 24, 412, 124, 46, 20); rr(g, 364, 412, 124, 46, 20); g.fillStyle = '#fffbe9'; for (const x of [58, 104, 408, 454]) { g.beginPath(); g.arc(x, 435, 17, 0, 7); g.fill() }
    g.fillStyle = '#f6ded8'; g.beginPath(); g.moveTo(0, 560); g.lineTo(0, 500); g.quadraticCurveTo(256, 462, 512, 500); g.lineTo(512, 560); g.fill(); g.fillStyle = '#f3efe4'; rr(g, 186, 512, 140, 34, 6)
  }
  return tex(c)
}
function buildBus(org) {
  const bus = new THREE.Group(), M = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o }), add = (g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; bus.add(q); return q }
  const paint = new THREE.MeshPhysicalMaterial({ color: '#bd1823', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }), skin = (map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.1 })
  add(new RoundedBoxGeometry(2.55, 2.85, 12, 5, 0.24), paint, 0, 1.86, 0)
  add(new RoundedBoxGeometry(2.42, 0.4, 11.7, 3, 0.1), M('#1b1b1e'), 0, 0.52, 0)
  const sg = new THREE.PlaneGeometry(11.56, 2.48), fg = new THREE.PlaneGeometry(2.14, 2.42)
  add(sg, skin(side(org, true)), 1.281, 1.86, 0).rotation.y = Math.PI / 2; add(sg, skin(side(org, false)), -1.281, 1.86, 0).rotation.y = -Math.PI / 2
  add(fg, skin(face(false)), 0, 1.84, 6.006); add(fg, skin(face(true)), 0, 1.84, -6.006).rotation.y = Math.PI
  add(new RoundedBoxGeometry(1.9, 0.36, 3.4, 3, 0.12), M('#d8d3cb'), 0, 3.42, -1.8); add(new RoundedBoxGeometry(1.7, 0.26, 2, 3, 0.1), M('#c4beb5'), 0, 3.38, 3)
  const [sc, sg2] = cv(512, 96), sign = tex(sc), led = add(new THREE.PlaneGeometry(1.72, 0.32), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false }), 0, 2.79, 6.02); led.castShadow = false
  const show = (t) => { sg2.fillStyle = '#0a0808'; sg2.fillRect(0, 0, 512, 96); sg2.fillStyle = '#ffb52e'; sg2.textAlign = 'center'; sg2.font = '800 68px "Archivo Variable"'; sg2.fillText(t, 256, 72); sign.needsUpdate = true }
  const wheels = [], tyre = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 32).rotateZ(Math.PI / 2), arch = new THREE.CylinderGeometry(0.66, 0.66, 0.06, 32).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(0.3, 0.3, 0.36, 8).rotateZ(Math.PI / 2)
  for (const x of [-1.15, 1.15]) for (const z of [3.75, -3.35]) { add(arch, M('#101012'), x * 1.113, 0.66, z); const w = new THREE.Group(); w.position.set(x * 1.06, 0.52, z); const a = new THREE.Mesh(tyre, M('#141416', { roughness: 0.9 })), b = new THREE.Mesh(rim, M('#b9b9bb', { metalness: 0.8, roughness: 0.3, flatShading: true })); a.castShadow = true; w.add(a, b); bus.add(w); wheels.push(w) }
  for (const x of [-1.5, 1.5]) { add(new THREE.BoxGeometry(0.32, 0.07, 0.07), M('#111'), x * 0.93, 3, 5.95); add(new RoundedBoxGeometry(0.16, 0.62, 0.26, 2, 0.05), M('#111'), x * 1.02, 2.62, 6.08) }
  bus.scale.setScalar(S); return { bus, wheels, show }
}

export function createGate(canvas, { org, labels, onStatus, onMode, inset }) {
  const small = innerWidth < 760, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  let ratio = Math.min(devicePixelRatio, small ? 1.6 : 1.75); renderer.setPixelRatio(ratio)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), haze = new THREE.Color('#f0d9b8'), camera = new THREE.PerspectiveCamera(42, 1, 0.3, 900)
  scene.fog = new THREE.Fog(haze, 60, 230)
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pm.dispose()
  scene.add(new THREE.HemisphereLight('#dfeeff', '#b99a68', 1.1))
  const sun = new THREE.DirectionalLight('#ffe0b0', 3.1); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; scene.add(sun, sun.target)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;void main(){float h=p.y;vec3 c=mix(vec3(.87,.69,.47),vec3(.27,.56,.86),smoothstep(-.03,.13,h));c=mix(c,vec3(.05,.24,.60),smoothstep(.08,.55,h));float s=max(0.,dot(p,normalize(vec3(-.62,.42,.5))));c+=vec3(1.,.8,.5)*(pow(s,500.)*3.+pow(s,14.)*.32);gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }))
  scene.add(sky)

  // Land
  const around = new THREE.Mesh(new THREE.PlaneGeometry(18 * 27, 16 * 30), new THREE.MeshStandardMaterial({ map: paintAround(), roughness: 0.85 })); around.rotation.x = -Math.PI / 2; around.position.set(X(69), 0, -N(26)); around.receiveShadow = true; scene.add(around)
  const shape = new THREE.Shape(sindh.map(([x, y]) => new THREE.Vector2(x, y))), slab = new THREE.ExtrudeGeometry(shape, { depth: TOP - 0.12, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 2 }); slab.rotateX(-Math.PI / 2)
  const top = new THREE.MeshStandardMaterial({ map: paintSindh(), roughness: 0.95 })
  top.onBeforeCompile = (s) => { // fine grain, so the ground stays crisp beside the bus
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=.82+.2*n2(vG*2.3)+.17*n2(vG*11.);')
  }
  const land = new THREE.Mesh(slab, [top, new THREE.MeshStandardMaterial({ color: '#8f5f3c', roughness: 0.9 })]); land.receiveShadow = true; scene.add(land)

  // Road
  const curve = new THREE.CatmullRomCurve3(LOOP.map(([a, b]) => new THREE.Vector3(X(a), TOP, -N(b))), true, 'centripetal'); curve.arcLengthDivisions = 2400
  const len = curve.getLength(), Q = 1500, pts = curve.getSpacedPoints(Q), line = pts.map((p) => [p.x, -p.z]), left = (t) => new THREE.Vector3(t.z, 0, -t.x)
  const ribbon = (half, y, mat) => { const v = [], uv = [], ix = []; for (let i = 0; i <= Q; i++) { const p = pts[i], l = left(curve.getTangentAt((i % Q) / Q)); v.push(p.x + l.x * half, TOP + y, p.z + l.z * half, p.x - l.x * half, TOP + y, p.z - l.z * half); uv.push(0, (i / Q) * Math.round(len / 4), 1, (i / Q) * Math.round(len / 4)); if (i) ix.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m) }
  ribbon(1.75, 0.04, new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.8, side: THREE.DoubleSide }))
  const roadGap = (x, y) => { let m = 1e9; for (let i = 0; i < Q; i += 3) m = Math.min(m, Math.hypot(x - line[i][0], y - line[i][1])); return m }

  // Trees, hills, towns. Anything that would block the view of the bus sinks into the ground.
  const eyeU = { value: new THREE.Vector3(0, 999, 0) }, busU = { value: new THREE.Vector3() }, polite = (m) => { m.onBeforeCompile = (s) => { s.uniforms.eyeP = eyeU; s.uniforms.busP = busU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 eyeP,busP;').replace('#include <begin_vertex>', `#include <begin_vertex>
    vec2 io=instanceMatrix[3].xz,sg=busP.xz-eyeP.xz;float hh=clamp(dot(io-eyeP.xz,sg)/max(dot(sg,sg),.01),0.,.86);float gap=distance(io,eyeP.xz+sg*hh);float up=eyeP.y<14.?smoothstep(2.9,4.3,gap):1.;transformed.y*=up;transformed.xz*=smoothstep(0.,.12,up);`) }; return m }
  const D = new THREE.Object3D(), many = (g, mat, list) => { const m = new THREE.InstancedMesh(g, mat, list.length); list.forEach((o, i) => { D.position.set(o.x, o.y ?? TOP, -o.n); D.rotation.set(0, o.r || 0, 0); D.scale.set(o.sx ?? o.s ?? 1, o.s ?? 1, o.sz ?? o.s ?? 1); D.updateMatrix(); m.setMatrixAt(i, D.matrix); if (o.c) m.setColorAt(i, new THREE.Color(o.c)) }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m }
  const trees = [], hills = [], homes = []
  for (let i = 0; i < 1500 && trees.length < (small ? 380 : 640); i++) { const p = line[Math.floor(rnd() * Q)], a = rnd() * 6.28, d = 2.7 + rnd() * rnd() * 20, x = p[0] + Math.cos(a) * d, n = p[1] + Math.sin(a) * d; if (inside(sindh, x, n) && roadGap(x, n) > 2.5 && near(indus, x, n) > 1.4 && (near(indus, x, n) < 17 || rnd() < 0.25)) trees.push({ x, n, s: 0.7 + rnd() * 0.8, r: rnd() * 6, c: ['#4f7a35', '#648b3c', '#3f6a30', '#7a9446'][i % 4] }) }
  for (let i = 0; i < 700 && hills.length < 90; i++) { const x = X(66.8 + rnd() * 0.95), n = N(25.4 + rnd() * 2.7); if (inside(sindh, x, n) && roadGap(x, n) > 8.5) hills.push({ x, n, s: 1.6 + rnd() * 4.6, sx: 3 + rnd() * 3.6, sz: 3.5 + rnd() * 5, r: rnd() * 3, c: ['#9c7a55', '#86674a', '#b08d63'][i % 3] }) }
  CITIES.forEach(([, a, b], ci) => { const big = ci === 0; for (let i = 0, k = 0; i < 900 && k < (big ? 110 : 42); i++) { const t = rnd() * 6.28, d = Math.pow(rnd(), 0.6) * (big ? 17 : 9), x = X(a) + Math.cos(t) * d, n = N(b) + Math.sin(t) * d, r = roadGap(x, n); if (r < 3.5 || !inside(sindh, x, n) || near(indus, x, n) < 1.6 || homes.some((h) => Math.hypot(h.x - x, h.n - n) < 1.75)) continue; const tall = big && r > 6 ? 2.5 + rnd() * rnd() * 11 : 0.9 + rnd() * (r > 6 ? 2.6 : 1.1); homes.push({ x, n, s: tall, sx: 1 + rnd() * 0.7, sz: 1 + rnd() * 0.7, r: Math.round(rnd() * 3) * 0.4, c: ['#f3e7d3', '#e8cfae', '#d9dad6', '#e5b899', '#cfdbe0'][i % 5] }); k++ } })
  const trunk = new THREE.CylinderGeometry(0.05, 0.08, 0.9, 5).translate(0, 0.45, 0), blob = (r, x, y, z) => new THREE.SphereGeometry(r, 12, 9).scale(1, 0.82, 1).translate(x, y, z), crown = mergeGeometries([blob(0.46, 0, 1.2, 0), blob(0.33, 0.3, 1.02, 0.12), blob(0.32, -0.27, 1.06, 0.16), blob(0.34, 0.02, 1.0, -0.3)])
  many(trunk, polite(new THREE.MeshStandardMaterial({ color: '#6b4a30' })), trees.map((t) => ({ ...t, c: null }))); many(crown, polite(new THREE.MeshStandardMaterial({ roughness: 1 })), trees)
  const hill = new THREE.ConeGeometry(1, 1, 9, 4).translate(0, 0.42, 0), hp = hill.attributes.position; for (let i = 0; i < hp.count; i++) { const k = 1 + Math.sin(hp.getX(i) * 9 + hp.getZ(i) * 7) * 0.16; hp.setX(i, hp.getX(i) * k); hp.setZ(i, hp.getZ(i) * k) } hill.computeVertexNormals()
  many(hill, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), hills)
  const [wc, wg] = cv(128, 128); wg.fillStyle = '#fff'; wg.fillRect(0, 0, 128, 128); for (let y = 8; y < 128; y += 24) for (let x = 8; x < 128; x += 24) { wg.fillStyle = (x + y) % 5 ? '#4b6673' : '#8fb0bd'; wg.fillRect(x, y, 13, 14) }
  const facade = polite(new THREE.MeshStandardMaterial({ map: tex(wc), roughness: 0.7 })), roof = polite(new THREE.MeshStandardMaterial({ color: '#efe4d2', roughness: 0.9 })); many(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), [facade, facade, roof, roof, facade, facade], homes)
  { // Mazar-e-Quaid in Karachi and the arched bridge at Sukkur
    const stone = new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.4 }), m = new THREE.Group(), put = (g, y) => { const q = new THREE.Mesh(g, stone); q.position.y = y; q.castShadow = true; m.add(q) }
    put(new THREE.BoxGeometry(6, 0.3, 6), 0.15); put(new THREE.CylinderGeometry(1.75, 2.3, 2, 4).rotateY(Math.PI / 4), 1.3); put(new THREE.SphereGeometry(1.28, 32, 16, 0, 6.3, 0, 1.6).scale(1, 1.12, 1), 2.25); put(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), 3.9)
    let best = [0, 0, 0]; for (let a = 0; a < 6.28; a += 0.2) { const x = X(67.03) + Math.cos(a) * 8, n = N(24.93) + Math.sin(a) * 8, r = inside(sindh, x, n) ? roadGap(x, n) : 0; if (r > best[2] && r < 7.6) best = [x, n, r] } m.position.set(best[0], TOP, -best[1]); scene.add(m)
    const steel = new THREE.MeshStandardMaterial({ color: '#6f7f86', metalness: 0.5, roughness: 0.5 })
    let last = -99; for (let i = 0; i < Q; i++) if (near(indus, ...line[i]) < 0.35 && i - last > 60) { last = i; const p = pts[i], t = curve.getTangentAt(i / Q), l = left(t); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.09, 8, 36, Math.PI).scale(1, 0.72, 1), steel); q.position.set(p.x + l.x * s * 2.3, TOP, p.z + l.z * s * 2.3); q.rotation.y = Math.atan2(-t.z, t.x); q.castShadow = true; scene.add(q) } }
  }
  const [pc, pg] = cv(128, 128), rg = pg.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, '#fffffff0'); rg.addColorStop(0.5, '#ffffff70'); rg.addColorStop(1, '#ffffff00'); pg.fillStyle = rg; pg.fillRect(0, 0, 128, 128)
  const puff = new THREE.SpriteMaterial({ map: tex(pc), transparent: true, opacity: 0.55, depthWrite: false, fog: false }), clouds = Array.from({ length: 26 }, (_, i) => { const s = new THREE.Sprite(puff), c = Math.floor(i / 4); s.position.set(-75 + ((c * 47) % 150) + (rnd() - 0.5) * 14, 30 + (c % 3) * 4 + rnd() * 2, -70 + ((c * 61) % 140) + (rnd() - 0.5) * 7); s.scale.set(11 + rnd() * 9, 6 + rnd() * 3, 1); scene.add(s); return s })

  // The bus, and some traffic in the other lane
  const { bus, wheels, show } = buildBus(org); scene.add(bus)
  const cars = ['#f4f1ea', '#2f5d8a', '#d9a22e', '#3f7d5a', '#e9e6df', '#7a7f86'].map((color, i) => { const g = new THREE.Group(), p = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1 }), a = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.3, 1.8, 3, 0.1), p), b = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.3, 0.95, 3, 0.12), new THREE.MeshPhysicalMaterial({ color: '#20292e', roughness: 0.15, clearcoat: 1 })); a.position.y = 0.3; b.position.set(0, 0.54, -0.1); a.castShadow = b.castShadow = true; g.add(a, b); for (const x of [-0.36, 0.36]) for (const z of [-0.55, 0.55]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 14).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#17181a' })); w.position.set(x, 0.16, z); g.add(w) } scene.add(g); return { g, u: (i + 0.5) / 6, v: 6.5 + (i % 3) * 0.8 } })
  const stops = CITIES.map(([name, a, b]) => { let u = 0, m = 1e9; for (let i = 0; i < Q; i++) { const d = Math.hypot(line[i][0] - X(a), line[i][1] - N(b)); if (d < m) { m = d; u = i / Q } } return { name, u, p: new THREE.Vector3(X(a), TOP + 5, -N(b)) } }).sort((a, b) => a.u - b.u)
  const place = (o, u, lane, dir) => { const t = curve.getTangentAt(u), p = curve.getPointAt(u), l = left(t); o.position.set(p.x + l.x * lane, TOP + 0.05, p.z + l.z * lane); o.rotation.y = Math.atan2(t.x * dir, t.z * dir) }

  let u = (stops.find((s) => s.name === 'Karachi').u + 0.012) % 1, v = 0, mode = 'map', want = null, hold = 0, status = '', intro = calm ? 1e9 : 4.2, mix = 0, spin = 0.55, lift = 0, zoom = 1, idle = 0, drag = null, W = 1, H = 1, slow = 0, seen = 0, raf = 0, last = 0, clock = 0
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), follow = new THREE.Vector3(), q = new THREE.Vector3(); let head = 0
  function size() { W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = 42; const i = inset(); camera.setViewOffset(W, H, i.x, i.y, W, H); camera.updateProjectionMatrix() }
  const ro = new ResizeObserver(size); ro.observe(canvas)
  const ahead = (x) => (x - u + 1) % 1
  function report() {
    const next = [...stops].sort((x, y) => ahead(x.u) - ahead(y.u)), t = hold > 0 && want === null ? next.reduce((m, s) => (Math.min(ahead(s.u), 1 - ahead(s.u)) < Math.min(ahead(m.u), 1 - ahead(m.u)) ? s : m)) : null
    const text = t ? `At ${t.name}` : `${next[next.length - 1].name} to ${(want || next[0]).name}`
    if (text !== status) { status = text; show((t || want || next[0]).name); onStatus(text) }
  }
  function step(dt) {
    clock += dt
    if (intro > 0 && (intro -= dt) <= 0 && !calm) set('ride')
    let speed = calm ? 0 : 7.5
    if (want) { const d = ahead(want.u) * len; speed = Math.min(34, Math.max(2, d * 1.1)); if (d < 0.35 || d > len - 0.6) { want = null; hold = 3.2; v = 0 } }
    if (hold > 0) { hold -= dt; speed = 0 }
    v += (speed - v) * Math.min(1, dt * (speed < v ? 3.5 : 1.3)); u = (u + (v * dt) / len) % 1; report()
    place(bus, u, 0.82, 1); bus.position.y += Math.sin(clock * 17) * 0.004 * Math.min(1, v); for (const w of wheels) w.rotation.x += (v * dt) / (0.52 * S)
    for (const c of cars) { if (!calm) c.u = (c.u - (c.v * dt) / len + 1) % 1; place(c.g, c.u, -0.82, -1) }
    clouds.forEach((c) => { c.position.x += dt * 0.7; if (c.position.x > 90) c.position.x = -90 }); puff.opacity = 0.55 * (1 - mix)
    if (!drag) { idle += dt; if (!calm && mode === 'ride') spin += dt * 0.1; else if (idle > 2) { const back = Math.sin(clock * 0.16) * 0.16; spin += (back - spin) * Math.min(1, dt * 0.9) } }
    mix += ((mode === 'ride' ? 1 : 0) - mix) * (calm ? 1 : Math.min(1, dt * 1.5)); const k = mix * mix * (3 - 2 * mix)
    // map view: all of Sindh. Ride view: circling the bus, never square behind a tall building
    const i = inset(), fw = Math.max(0.3, 1 - Math.abs(i.x) * 2 / W), fh = Math.max(0.3, 1 - Math.abs(i.y) * 2 / H), fit = Math.max(150 / fh, 128 / (camera.aspect * fw)) / (2 * Math.tan(0.367)) * zoom
    a.set(Math.sin(spin) * fit * 0.62, fit * (0.8 + lift * 0.3), Math.cos(spin) * fit * 0.62); q.set(-2, 0, 4); a.add(q)
    let turn = bus.rotation.y - head; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); head += turn * Math.min(1, dt * 2)
    const d = 11.5 * zoom * Math.max(1, 1.15 / (camera.aspect * fw)), ang = head + spin; follow.lerp(bus.position, Math.min(1, dt * 9)); b.set(follow.x + Math.sin(ang) * d, TOP + 3.9 * zoom + lift * 6, follow.z + Math.cos(ang) * d)
    eye.lerpVectors(a, b, k); look.lerpVectors(q, follow, k); look.y += k * 0.7; camera.position.copy(eye); camera.lookAt(look); eyeU.value.copy(eye); busU.value.copy(bus.position)
    scene.fog.near = 260 - k * 215; scene.fog.far = 700 - k * 520
    const r = 95 - k * 71, sc = sun.shadow.camera; sun.target.position.copy(look); sun.position.set(look.x - 62, look.y + 48, look.z + 50); if (Math.abs(sc.right - r) > 0.5) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 1; sc.far = 260; sc.updateProjectionMatrix() }
    renderer.render(scene, camera)
    for (const s of stops) { const el = labels[s.name]; if (!el) continue; q.copy(s.p).project(camera); const far = s.p.distanceTo(camera.position), on = q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05 && (k < 0.5 || far < 75); el.style.opacity = on ? 1 : 0; el.style.visibility = on ? 'visible' : 'hidden'; el.style.transform = `translate(${SIDE[s.name]}%,-100%) translate(${((q.x + 1) / 2) * W}px,${((1 - q.y) / 2) * H}px)` }
  }
  function loop(t) { raf = requestAnimationFrame(loop); const real = (t - last) / 1000 || 0, dt = Math.min(0.05, real); last = t; if (document.hidden || !W) return; step(dt); if (++seen > 30) { slow = slow * 0.94 + Math.min(real, 0.3) * 0.06; if (slow > 0.036 && ratio > 0.75) { ratio = Math.max(0.75, ratio - 0.3); renderer.setPixelRatio(ratio); size(); seen = 0; slow = 0 } } }
  function set(m) { intro = 0; if (m === mode) return; mode = m; onMode(m); zoom = 1; lift = 0; idle = 0; spin = m === 'ride' ? 0.62 : 0 }
  const down = (e) => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) }, move = (e) => { if (!drag) return; spin -= (e.clientX - drag[0]) * 0.006; lift = Math.max(-0.35, Math.min(1.2, lift + (e.clientY - drag[1]) * 0.005)); drag = [e.clientX, e.clientY]; idle = 0; if (mode === 'map') intro = 0 }, up = () => { drag = null }, wheel = (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(1.7, zoom * (1 + e.deltaY * 0.0008))) }
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('wheel', wheel, { passive: false })
  size(); place(bus, u, 0.82, 1); follow.copy(bus.position); head = bus.rotation.y; raf = requestAnimationFrame(loop)
  return {
    set, go(name) { want = stops.find((s) => s.name === name); hold = 0; if (calm) { u = want.u; want = null; hold = 1e9 } set('ride') },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); for (const [n, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel]]) canvas.removeEventListener(n, f); scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose() } }); renderer.dispose() },
  }
}
