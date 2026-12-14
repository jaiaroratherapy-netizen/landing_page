import { alpha, blend, clamp, ease, ellipse, glow, lerp, line, noise, rand, shape, solid, Spring, TAU, tube, type Ctx, type P } from './core'

/** The part of the world that is on screen. */
export type View = { x0: number; y0: number; x1: number; y1: number }
export type Sky = { top: string; mid: string; low: string; sun: string; far: string; near: string; floor: string; floorD: string; wood: string; a1: string; a2: string; aD: string; pot: string; leaf: string; leafD: string; leafL: string; night: number }

export const DAY: Sky = { top: '#F3D9A4', mid: '#F8E5BE', low: '#FBEBD0', sun: '#FFF6DC', far: '#D9C79C', near: '#B3C08F', floor: '#D9A877', floorD: '#B57E55', wood: '#6B3567', a1: '#A62B4E', a2: '#F8E8C6', aD: '#701A3C', pot: '#B9633F', leaf: '#6F9460', leafD: '#456840', leafL: '#A9C48B', night: 0 }
export const NIGHT: Sky = { top: '#1F0F2B', mid: '#3D1D45', low: '#7A3B5C', sun: '#FBEBC4', far: '#42264E', near: '#2B1938', floor: '#573048', floorD: '#341B32', wood: '#251028', a1: '#8C2446', a2: '#CBB08C', aD: '#4A1230', pot: '#7C3F36', leaf: '#4A6950', leafD: '#2A4236', leafL: '#7C9A73', night: 1 }

/** Breeze: slow gusts, shared by everything that can move. */
export const wind = (t: number, x = 0) => noise(t * 0.22 - x * 0.0016, 31) * 0.7 + noise(t * 0.75 - x * 0.005, 32) * 0.3

export function backdrop(c: Ctx, v: View, s: Sky, t: number, par: number, ground: number) {
  const W = v.x1 - v.x0, cx = (v.x0 + v.x1) / 2
  const g = c.createLinearGradient(0, v.y0, 0, ground); g.addColorStop(0, s.top); g.addColorStop(0.55, s.mid); g.addColorStop(1, s.low)
  c.fillStyle = g; c.fillRect(v.x0, v.y0, W, v.y1 - v.y0)
  const sx = cx - W * 0.22 + par * 0.15, sy = lerp(v.y0, ground, 0.44)
  if (s.night) for (let i = 0; i < 46; i++) { const a = 0.25 + 0.6 * Math.abs(noise(t * (0.4 + rand(i) * 0.7), i)); c.fillStyle = alpha('#FFF1D0', a); const r = 0.8 + rand(i + 9) * 1.3; ellipse(c, v.x0 + rand(i + 1) * W, v.y0 + rand(i + 5) * (ground - v.y0) * 0.62, r, r); c.fill() }
  glow(c, sx, sy, 230, s.sun, s.night ? 0.3 : 0.95)
  c.fillStyle = s.sun; ellipse(c, sx, sy, 38, 38); c.fill()
  if (s.night) { c.fillStyle = alpha('#C9A98C', 0.28); ellipse(c, sx - 10, sy - 6, 8, 7); c.fill(); ellipse(c, sx + 11, sy + 9, 6, 5); c.fill() }

  // clouds: soft lobes that cross slowly
  for (let i = 0; i < 3; i++) {
    const span = W + 320, x = v.x0 - 160 + ((rand(i + 70) * span + t * (3 + i * 1.3)) % span), y = lerp(v.y0, ground, 0.34 + i * 0.12)
    c.fillStyle = alpha(s.night ? '#8A5574' : '#FFF8E8', s.night ? 0.2 : 0.75)
    c.beginPath(); for (let k = 0; k < 5; k++) { const r = 12 + rand(i * 7 + k) * 13; c.moveTo(x + k * 21 + r, y); c.ellipse(x + k * 21, y - Math.sin(k / 4 * Math.PI) * 9, r * 1.35, r * 0.72, 0, 0, TAU) } c.fill()
  }
  // hills and treeline, each layer moving a little less than the one in front
  const ridge = (y: number, amp: number, f: number, seed: number, col: string, p: number) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(v.x0 - 20, ground + 4)
    for (let x = v.x0 - 20; x <= v.x1 + 20; x += 14) c.lineTo(x, y - (noise((x - p) * f, seed) * 0.6 + 0.4) * amp - noise((x - p) * f * 4.3, seed + 1) * amp * 0.13)
    c.lineTo(v.x1 + 20, ground + 4); c.fill()
  }
  ridge(ground - 74, 62, 0.0062, 41, s.far, par * 0.3)
  ridge(ground - 42, 40, 0.011, 43, blend(s.far, s.near, 0.55), par * 0.5)
  for (let i = 0; i < 9; i++) {
    const x = v.x0 + (i + rand(i + 20) * 0.7) / 9 * W + par * 0.7, h = 40 + rand(i + 33) * 44, w = wind(t, x) * 2.4
    c.fillStyle = blend(s.near, s.leafD, 0.12 + rand(i) * 0.2)
    c.fill(shape([[x - 24, ground], [x - 30 + w * 0.4, ground - h * 0.5], [x - 14 + w, ground - h * 0.92], [x + 6 + w * 1.2, ground - h], [x + 24 + w * 0.8, ground - h * 0.66], [x + 25, ground]]))
  }
  if (s.night) for (let i = 0; i < 7; i++) { const x = v.x0 + rand(i + 60) * W; glow(c, x, ground - 22 - rand(i) * 26, 11, '#FFCB6B', 0.45 + noise(t * 0.6, i + 80) * 0.15) }
}

export function step(c: Ctx, v: View, s: Sky, ground: number, lip: number) {
  const g = c.createLinearGradient(0, ground, 0, v.y1); g.addColorStop(0, blend(s.floor, s.sun, 0.22 * (1 - s.night))); g.addColorStop(0.35, s.floor); g.addColorStop(1, s.floorD)
  c.fillStyle = g; c.fillRect(v.x0, ground, v.x1 - v.x0, v.y1 - ground)
  c.fillStyle = alpha(s.floorD, 0.35); c.fillRect(v.x0, ground - 1, v.x1 - v.x0, 3)
  // a rangoli ring on the step, drawn flat in perspective
  c.save(); c.translate(0, lip); c.scale(1, 0.24); c.strokeStyle = alpha(s.night ? '#E9BE8E' : '#FFF4DC', 0.6); c.lineWidth = 3.2
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; c.beginPath(); c.arc(Math.cos(a) * 212, Math.sin(a) * 212, 27, a - 1.5, a + 1.5); c.stroke() }
  c.beginPath(); c.arc(0, 0, 192, 0, TAU); c.stroke(); c.restore()
}

export function cushion(c: Ctx, s: Sky, squash: number) {
  c.fillStyle = alpha('#3A1420', 0.28); ellipse(c, 8, 334, 190, 22); c.fill()
  const w = 170 + squash * 2, y = 305 + squash
  const p = shape([[-w, y], [-w + 18, y - 19], [-80, y - 24], [80, y - 24], [w - 18, y - 19], [w, y], [w - 16, y + 20], [90, y + 30], [0, y + 32], [-90, y + 30], [-w + 16, y + 20]])
  solid(c, p, s.wood, blend(s.wood, '#1A0818', 0.5), blend(s.wood, '#E0A0B8', 0.6), 13, 6)
  c.strokeStyle = alpha('#E9BE62', 0.85); c.lineWidth = 3; c.stroke(line([[-w + 2, y + 3], [-92, y + 16], [0, y + 19], [92, y + 16], [w - 2, y + 3]]))
}

/** Scalloped shop awning. Each scallop is a small pendulum pushed by the breeze. */
export class Awning {
  private sp: Spring[] = Array.from({ length: 40 }, (_, i) => new Spring(0, 0.85 + rand(i) * 0.25, 0.16))
  draw(c: Ctx, v: View, s: Sky, t: number, dt: number, depth: number) {
    const W = v.x1 - v.x0, n = Math.max(7, Math.min(38, Math.round(W / 62) | 1)), w = W / n, y = v.y0 + depth, top = v.y0 - 6
    const edge = (i: number) => y + Math.sin(i / n * Math.PI) * 5 + wind(t, i * w) * 1.8
    // shade the awning throws on the sky behind it
    const g = c.createLinearGradient(0, y, 0, y + 110); g.addColorStop(0, alpha('#4A1E48', s.night ? 0.4 : 0.2)); g.addColorStop(1, alpha('#4A1E48', 0)); c.fillStyle = g; c.fillRect(v.x0, y, W, 110)
    for (let i = 0; i < n; i++) {
      const x = v.x0 + i * w, sw = this.sp[i].step(wind(t, x) * 9, dt), col = i % 2 ? s.a2 : s.a1, dk = i % 2 ? blend(s.a2, s.aD, 0.32) : s.aD
      const a = edge(i), b = edge(i + 1), tx = (q: number) => lerp((v.x0 + v.x1) / 2, q, 0.93)
      const k = c.createLinearGradient(0, top, 0, y); k.addColorStop(0, dk); k.addColorStop(0.5, col); k.addColorStop(1, blend(col, '#FFFFFF', 0.12))
      c.fillStyle = k; c.beginPath(); c.moveTo(tx(x), top); c.lineTo(tx(x + w), top); c.lineTo(x + w + 0.6, b); c.lineTo(x, a); c.fill()
      const L = 27 + sw * 0.3
      const p = new Path2D(); p.moveTo(x, a); p.lineTo(x + w + 0.6, b); p.bezierCurveTo(x + w + sw * 0.7, b + L * 0.8, x + w * 0.78 + sw, b + L * 1.22, x + w / 2 + sw, (a + b) / 2 + L * 1.24); p.bezierCurveTo(x + w * 0.22 + sw, a + L * 1.22, x + sw * 0.7, a + L * 0.8, x, a)
      const f = c.createLinearGradient(x + sw, 0, x + w + sw, 0); f.addColorStop(0, blend(col, dk, 0.5)); f.addColorStop(0.35 + sw * 0.015, blend(col, '#FFFFFF', 0.08)); f.addColorStop(1, blend(col, dk, 0.62))
      c.fillStyle = f; c.fill(p); c.strokeStyle = alpha('#E2B65B', 0.9); c.lineWidth = 2; c.stroke(p)
    }
    c.fillStyle = alpha(s.aD, 0.4); c.beginPath(); c.moveTo(v.x0, edge(0)); for (let i = 1; i <= n; i++) c.lineTo(v.x0 + i * w, edge(i)); for (let i = n; i >= 0; i--) c.lineTo(v.x0 + i * w, edge(i) + 5); c.fill()
  }
}

/** Potted plant: every stem bends along its length, tips last. */
export function plant(c: Ctx, s: Sky, x: number, y: number, k: number, t: number, seed: number) {
  c.save(); c.translate(x, y); c.scale(k, k)
  c.fillStyle = alpha('#3A1420', 0.22); ellipse(c, 6, 2, 42, 8); c.fill()
  for (let i = 0; i < 11; i++) {
    const a = (i / 10 - 0.5) * 2.3 + (rand(seed + i) - 0.5) * 0.3, len = 74 + rand(seed + i + 4) * 48
    const bend = wind(t, x + i * 30) * 0.13 + noise(t * 0.8, seed + i) * 0.03
    const pts: P[] = []; let px = a * 9, py = -50, an = a * 0.45
    for (let j = 0; j <= 8; j++) { pts.push([px, py]); an += a * 0.075 + bend * (j / 8); px += Math.sin(an) * len / 8; py -= Math.cos(an) * len / 8 }
    const col = blend(s.leaf, i % 3 ? s.leafL : s.leafD, rand(seed + i + 8) * 0.5)
    solid(c, tube(pts, (q) => Math.max(0.6, 8.8 * Math.sin(clamp(q * 0.9 + 0.1) * Math.PI) + 0.8)), col, s.leafD, s.leafL, 4, 4)
    c.strokeStyle = alpha(s.leafD, 0.45); c.lineWidth = 1; c.stroke(line(pts))
  }
  solid(c, shape([[-30, -52], [0, -56], [30, -52], [27, -26], [20, 0], [0, 4], [-20, 0], [-27, -26]]), s.pot, blend(s.pot, '#2A0E14', 0.5), blend(s.pot, '#FFD9A8', 0.55), 10, 6)
  solid(c, shape([[-34, -56], [0, -61], [34, -56], [34, -45], [0, -40], [-34, -45]]), blend(s.pot, '#FFD9A8', 0.14), blend(s.pot, '#2A0E14', 0.5), blend(s.pot, '#FFE2BC', 0.6), 7, 4)
  c.restore()
}

/** A glass jar of something from the shop. */
export function jar(c: Ctx, s: Sky, x: number, y: number, k: number, fill: string) {
  c.save(); c.translate(x, y); c.scale(k, k)
  c.fillStyle = alpha('#3A1420', 0.22); ellipse(c, 5, 1, 27, 5); c.fill()
  const p = shape([[-21, -4], [-23, -30], [-20, -54], [-12, -60], [12, -60], [20, -54], [23, -30], [21, -4], [0, 1]])
  c.fillStyle = alpha('#FFFFFF', s.night ? 0.14 : 0.4); c.fill(p); c.save(); c.clip(p)
  c.fillStyle = blend(fill, s.wood, s.night * 0.45); c.fillRect(-30, -40, 60, 50)
  for (let i = 0; i < 46; i++) { c.fillStyle = alpha(i % 2 ? '#FFF0CC' : '#3A1420', 0.2); ellipse(c, -22 + rand(i + 3) * 44, -40 + rand(i + 12) * 41, 2.4, 1.9); c.fill() }
  const g = c.createLinearGradient(-23, 0, 23, 0); g.addColorStop(0, 'rgba(255,255,255,.32)'); g.addColorStop(0.2, 'rgba(255,255,255,.06)'); g.addColorStop(1, alpha('#3A1420', 0.3)); c.fillStyle = g; c.fillRect(-30, -64, 60, 70)
  c.fillStyle = 'rgba(255,255,255,.55)'; c.fill(shape([[-16, -50], [-13, -50], [-14, -18], [-17, -18]])); c.restore()
  solid(c, shape([[-16, -70], [16, -70], [17, -59], [-17, -59]]), '#B9903F', '#6E4C1C', '#F4D68F', 5, 4)
  c.restore()
}

/** Dust in the light by day, fireflies by night. */
export function motes(c: Ctx, v: View, s: Sky, t: number, n = 24) {
  for (let i = 0; i < n; i++) {
    const W = v.x1 - v.x0, H = v.y1 - v.y0, x = v.x0 + (((rand(i) + t * 0.006 * (0.5 + rand(i + 2))) % 1) * W) + noise(t * 0.2, i + 100) * 26
    const y = v.y0 + H * (0.2 + 0.7 * rand(i + 5)) + noise(t * 0.17, i + 140) * 30, pulse = 0.5 + 0.5 * noise(t * (s.night ? 0.9 : 0.3), i + 180)
    if (s.night) glow(c, x, y, 9, '#FFD873', pulse * 0.75); else glow(c, x, y, 3 + rand(i) * 3, '#FFFFFF', 0.25 + pulse * 0.55)
  }
}

/** A sparrow that pecks, hops and looks about, the way they do: still, then sudden. */
export class Sparrow {
  private head = new Spring(0, 6, 0.8); private tail = new Spring(0, 4.5, 0.3); private next = 1; private want = 0; private hop = 9; private x = 0; private from = 0; private to = 0; private peck = 9
  draw(c: Ctx, x: number, y: number, k: number, t: number, dt: number, night: number) {
    if (t > this.next || this.next - t > 6) {
      const r = rand(Math.floor(t * 60)); this.next = t + 0.35 + rand(t) * 1.7
      if (r < 0.22) { this.hop = 0; this.from = this.x; this.to = clamp(this.x + (rand(t + 1) - 0.5) * 34, -18, 18); this.tail.v = 5 } else if (r < 0.42) this.peck = 0; else this.want = (rand(t + 2) - 0.5) * 1.3
    }
    this.hop += dt / 0.24; this.peck += dt / 0.42
    const h = clamp(this.hop); this.x = lerp(this.from, this.to, ease(h))
    const pk = this.peck < 1 ? Math.sin(this.peck * Math.PI) : 0, hd = this.head.step(this.want, dt), tl = this.tail.step(0, dt)
    const br = Math.sin(t * 5) * 0.4
    c.save(); c.translate(x + this.x, y - Math.sin(h * Math.PI) * 12); c.scale(k, k)
    c.fillStyle = alpha('#3A1420', 0.2); ellipse(c, 2, Math.sin(h * Math.PI) * 12 / k, 14, 3); c.fill()
    c.strokeStyle = '#8A5A3C'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-3, -8); c.lineTo(-4, 0); c.lineTo(-8, 0); c.moveTo(3, -8); c.lineTo(3, 0); c.lineTo(-1, 0); c.stroke()
    c.rotate(-pk * 0.5)
    const dim = (q: string) => blend(q, '#2B1233', night * 0.4)
    c.save(); c.translate(11, -14); c.rotate(-0.35 + tl * 0.12); solid(c, shape([[0, -3], [20, -4], [21, 1], [0, 4]]), dim('#7A5036'), dim('#4C2E20'), dim('#A87850'), 2, 3); c.restore()
    solid(c, shape([[-13, -17], [-8, -27 - br], [4, -25 - br], [14, -15], [8, -7], [-5, -6 + br * 0.5]]), dim('#E4CDA8'), dim('#A98864'), dim('#FFF3DC'), 4, 5)
    solid(c, shape([[-5, -22], [5, -24], [16, -14], [10, -10], [-1, -12]]), dim('#92603C'), dim('#5A3522'), dim('#C08D5C'), 3, 4)
    c.strokeStyle = alpha('#F4E3C4', 0.7); c.lineWidth = 1.2; c.stroke(line([[0, -17], [6, -17], [12, -13]]))
    c.translate(-9, -27); c.rotate(hd * 0.35)
    solid(c, shape([[-8.5, 0], [-5, -8], [3, -8.5], [8, -2], [5, 6], [-4, 6.5]]), dim('#8C5A3A'), dim('#56331F'), dim('#BB8858'), 3, 4)
    c.fillStyle = dim('#F0DFC0'); c.fill(shape([[-7.5, 1], [-1, 1], [3, 5], [-3, 6.4], [-7, 4]])); c.fillStyle = '#3E2A26'; c.beginPath(); c.moveTo(-7.5, -1.6); c.lineTo(-14 - hd, 1); c.lineTo(-7.5, 2.2); c.fill()
    c.fillStyle = '#160B0C'; ellipse(c, -3.2, -1.8, 1.7, 1.7); c.fill(); c.fillStyle = '#FFF'; ellipse(c, -3.7, -2.4, 0.55, 0.55); c.fill()
    c.restore()
  }
}

// ---------- particles that follow air, steam and water ----------

type Dot = { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; seed: number }
export class Drift {
  d: Dot[] = []; private acc = 0
  emit(rate: number, dt: number, make: () => Partial<Dot>) {
    this.acc += rate * dt
    while (this.acc > 1) { this.acc--; if (this.d.length < 130) this.d.push({ x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 2, r: 4, seed: Math.random() * 99, ...make() }) }
  }
  step(t: number, dt: number, f: (d: Dot, n: P) => void) {
    for (const d of this.d) { d.age += dt; f(d, [noise(d.y * 0.014 + t * 0.5, 61) , noise(d.x * 0.014 + t * 0.4 + d.seed, 62)]); d.x += d.vx * dt; d.y += d.vy * dt }
    this.d = this.d.filter((d) => d.age < d.life)
  }
  paint(c: Ctx, col: string, a: number, grow = 1) {
    for (const d of this.d) { const k = d.age / d.life; glow(c, d.x, d.y, d.r * (1 + k * grow), col, a * Math.sin(Math.min(1, k * 1.02) * Math.PI)) }
  }
}

// ---------- the stream ----------

export type Leaf = { text: string; u: number; v: number; rot: number; seed: number; born: number; hue: number }
export class Stream {
  leaves: Leaf[] = []; private rip: { u: number; v: number; age: number }[] = []; private last = 0
  constructor() { for (let i = 0; i < 5; i++) this.leaves.push({ text: '', u: rand(i + 2) * 1.1, v: 0.18 + rand(i + 6) * 0.64, rot: rand(i) * 6, seed: i + 1, born: -9, hue: rand(i + 3) }) }
  add(text: string, t: number) { this.leaves.push({ text, u: 0.97, v: 0.5, rot: 0.1, seed: Math.random() * 90, born: t, hue: Math.random() }); if (this.leaves.length > 12) this.leaves.splice(this.leaves.findIndex((l) => l.text), 1) }
  // u: 0 far .. 1 near, v: 0..1 across. The stream bends as it recedes.
  private at(w: View, u: number, v: number): P & { k?: number } {
    const H = w.y1 - w.y0, W = w.x1 - w.x0, k = 1 / (1 + (1 - u) * 5.2), y = w.y0 + H * (0.402 + (k - 0.16) / 0.84 * 0.78)
    const mid = (w.x0 + w.x1) / 2 + Math.sin((1 - u) * 3.3) * Math.min(W, 460) * 0.17
    const wide = Math.min(W * 0.94, 640) * k * 1.04
    return [mid + (v - 0.5) * wide, y]
  }
  private k(u: number) { return 1 / (1 + (1 - u) * 5.2) }
  draw(c: Ctx, w: View, s: Sky, t: number, dt: number, awning: () => void) {
    const W = w.x1 - w.x0, H = w.y1 - w.y0, hz = w.y0 + H * 0.4
    backdrop(c, w, s, t, 0, hz)
    const g = c.createLinearGradient(0, hz, 0, w.y1); g.addColorStop(0, blend(s.near, s.leafL, 0.3)); g.addColorStop(1, blend(s.leaf, s.leafD, 0.35)); c.fillStyle = g; c.fillRect(w.x0, hz - 1, W, w.y1 - hz + 1)
    const L: P[] = [], R: P[] = []
    for (let i = 0; i <= 16; i++) { const u = i / 16 * 1.12, n = noise(i * 0.8, 51) * 0.03; L.push(this.at(w, u, -0.02 + n)); R.push(this.at(w, u, 1.02 + noise(i * 0.8, 52) * 0.03)) }
    const bank = new Path2D(), water = new Path2D()
    const trace = (p: Path2D, o: number) => { L.forEach((q, i) => p.lineTo(q[0] - o * this.k(i / 16 * 1.12), q[1])); [...R].reverse().forEach((q, i) => p.lineTo(q[0] + o * this.k((16 - i) / 16 * 1.12), q[1])); p.closePath() }
    trace(bank, 17); trace(water, 0); c.fillStyle = blend(s.floorD, s.leafD, 0.4); c.fill(bank)
    const wg = c.createLinearGradient(0, hz, 0, w.y1); wg.addColorStop(0, s.night ? '#B4708A' : '#FBEBCB'); wg.addColorStop(0.3, s.night ? '#5F3B69' : '#B9D2C0'); wg.addColorStop(1, s.night ? '#2A2044' : '#5F978F')
    c.fillStyle = wg; c.fill(water); c.save(); c.clip(water)
    // light on moving water: short strokes carried by the current
    for (let i = 0; i < 120; i++) {
      const u = 1.1 - ((rand(i) + t * (0.026 + rand(i + 4) * 0.012)) % 1) * 1.1, v = rand(i + 8) + noise(t * 0.25 + i, 55) * 0.02, p = this.at(w, u, v), k = this.k(u), len = (16 + rand(i + 2) * 46) * k
      const a = (0.12 + 0.4 * rand(i + 3)) * clamp(u * 4) * (0.6 + 0.4 * noise(t * 1.4 + i, 56))
      c.strokeStyle = i % 4 ? alpha('#FFFFFF', a * (s.night ? 0.5 : 1)) : alpha('#2F5F60', a * 0.7); c.lineWidth = 2.6 * k + 0.2
      c.beginPath(); c.moveTo(p[0] - len, p[1]); c.quadraticCurveTo(p[0], p[1] + Math.sin(t * 1.6 + i) * 5 * k, p[0] + len, p[1]); c.stroke()
    }
    if (t - this.last > 0.7) { this.last = t; for (const l of this.leaves) if (l.u > 0.08) this.rip.push({ u: l.u, v: l.v, age: 0 }) }
    if (t < this.last) this.last = t
    this.rip = this.rip.filter((r) => (r.age += dt) < 2.4)
    for (const r of this.rip) { const p = this.at(w, r.u, r.v), k = this.k(r.u), q = r.age / 2.4; c.strokeStyle = alpha('#FFFFFF', 0.36 * (1 - q)); c.lineWidth = 1.8 * k; ellipse(c, p[0], p[1] + 4 * k, (34 + q * 60) * k, (11 + q * 21) * k); c.stroke() }
    c.restore()
    // stones and grass on the banks
    for (let i = 0; i < 14; i++) { const u = 0.16 + (i / 14) * 0.95, side = i % 2, p = this.at(w, u, side ? 1.06 + rand(i) * 0.06 : -0.06 - rand(i) * 0.06), k = this.k(u); solid(c, shape([[p[0] - 25 * k, p[1] + 5 * k], [p[0] - 17 * k, p[1] - 11 * k], [p[0] + 5 * k, p[1] - 17 * k], [p[0] + 24 * k, p[1] - 5 * k], [p[0] + 21 * k, p[1] + 8 * k], [p[0], p[1] + 11 * k]]), s.night ? '#5D4560' : '#B9A58C', s.night ? '#2E2038' : '#786452', s.night ? '#8E7390' : '#E9DCC4', 8 * k, 4) }
    for (let i = 0; i < 46; i++) {
      const u = 0.12 + rand(i + 200) * 1, side = i % 2, off = 0.12 + rand(i + 210) * 0.5, p = this.at(w, u, side ? 1 + off : -off), k = this.k(u)
      for (let j = 0; j < 4; j++) { const h = (34 + rand(i + j * 9) * 40) * k, b = wind(t, p[0] + j * 8) * 15 * k + (j - 1.5) * 9 * k; c.fillStyle = blend(s.leaf, j % 2 ? s.leafL : s.leafD, 0.55); const x = p[0] + (j - 1.5) * 6 * k; c.beginPath(); c.moveTo(x - 2.5 * k, p[1]); c.quadraticCurveTo(x + b * 0.2, p[1] - h * 0.6, x + b, p[1] - h); c.quadraticCurveTo(x + b * 0.2 + 3 * k, p[1] - h * 0.5, x + 2.5 * k, p[1]); c.fill() }
    }
    for (const l of [...this.leaves].sort((a, b) => a.u - b.u)) {
      const age = t - l.born
      l.u -= dt * (0.03 + 0.035 * l.u) * (l.text ? clamp((age - 1.2) / 3, 0, 1) : 1); l.v = clamp(l.v + noise(t * 0.14, l.seed) * dt * 0.035, 0.14, 0.86); l.rot += noise(t * 0.18, l.seed + 9) * dt * (l.text ? 0.07 : 0.4)
      if (l.text) l.rot = clamp(l.rot, -0.3, 0.3)
      const fall = l.text ? 1 - ease(age / 1.2) : 0, p = this.at(w, l.u, l.v), k = this.k(l.u) * (l.text ? 1.3 : 0.8)
      this.leaf(c, p[0] + Math.sin(age * 4) * 24 * fall, p[1] - fall * 130 + Math.sin(t * 1.5 + l.seed) * 2.4 * k, k, l, t, clamp(l.u * 9), s)
    }
    this.leaves = this.leaves.filter((l) => { if (l.u > 0.005) return true; if (!l.text) { l.u = 1.12; l.v = 0.15 + Math.random() * 0.7; return true } return false })
    motes(c, w, s, t, 18); awning()
  }
  private leaf(c: Ctx, x: number, y: number, k: number, l: Leaf, t: number, a: number, s: Sky) {
    const tilt = 0.5 + noise(t * 0.5, l.seed + 20) * 0.06, len = l.text ? 100 : 54, wd = l.text ? 46 : 25
    c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(k, k * (l.text ? 0.78 : tilt + 0.12)); c.rotate(l.rot)
    const p = shape([[-len, 2], [-len * 0.55, -wd * 0.82], [0, -wd], [len * 0.55, -wd * 0.66], [len, 0], [len * 0.55, wd * 0.66], [0, wd], [-len * 0.55, wd * 0.82]])
    c.save(); c.translate(7, 13); c.fillStyle = alpha('#163A3C', 0.28); c.fill(p); c.restore()
    const b = blend('#E2A13B', '#BE4A45', l.hue * (l.text ? 0.25 : 0.9)), d = blend(b, '#4A1420', 0.45)
    solid(c, p, b, d, blend(b, '#FFF0C0', 0.6), 9, 6)
    c.save(); c.clip(p); c.strokeStyle = alpha('#FFF0C0', l.text ? 0.32 : 0.5); c.lineWidth = 2; c.stroke(line([[-len - 14, 5], [-len * 0.4, -2], [len, 0]])); c.lineWidth = 1.2
    for (let i = -3; i <= 3; i++) { c.stroke(line([[i * len * 0.24, 0], [i * len * 0.24 + wd * 0.55, -wd]])); c.stroke(line([[i * len * 0.24, 0], [i * len * 0.24 + wd * 0.55, wd]])) } c.restore()
    c.strokeStyle = d; c.lineWidth = 4; c.stroke(line([[-len, 2], [-len - 14, 5], [-len - 24, 13]]))
    if (l.text) {
      c.fillStyle = '#3B1220'; c.textAlign = 'center'; c.textBaseline = 'middle'; let size = 25; const font = (z: number) => { c.font = `700 ${z}px ${getComputedStyle(document.body).fontFamily}` }; font(size)
      const words = l.text.split(/\s+/), lines: string[] = ['']; for (const q of words) { const nx = (lines[lines.length - 1] + ' ' + q).trim(); if (c.measureText(nx).width > 140 && lines[lines.length - 1]) lines.push(q); else lines[lines.length - 1] = nx }
      if (lines.length > 2) size = 18; const widest = Math.max(...lines.map((q) => c.measureText(q).width)); font(Math.min(size, size * 148 / widest)); const lh = Math.min(size, 24) * 1.04
      lines.slice(0, 3).forEach((q, i, arr) => c.fillText(q, 2, (i - (arr.length - 1) / 2) * lh, 160))
    }
    c.restore(); void s
  }
}
