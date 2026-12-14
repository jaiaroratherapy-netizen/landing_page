// Small maths + drawing kit shared by every illustration. No dependencies.

export type Ctx = CanvasRenderingContext2D
export type P = [number, number]

export const TAU = Math.PI * 2
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const mix = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
/** 0→1 with a soft start and end (zero velocity and acceleration at both). */
export const ease = (t: number) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10) }
export const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))

const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
/** Smooth 1-D noise in -1..1: the drift that keeps a resting body from looking frozen. */
export function noise(t: number, seed = 0) {
  const i = Math.floor(t), f = t - i
  return lerp(hash(i + seed * 57), hash(i + 1 + seed * 57), f * f * (3 - 2 * f)) * 2 - 1
}
export const rand = hash

/** A damped spring. Heavier parts get a lower frequency, so they arrive late and settle. */
export class Spring {
  v = 0
  constructor(public x: number, public freq = 2, public damp = 0.85) {}
  step(target: number, dt: number) {
    const w = this.freq * TAU
    // semi-implicit, sub-stepped so a slow phone never makes it explode
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.damp * w * this.v) * h
      this.x += this.v * h
    }
    return this.x
  }
}

// ---------- colour ----------

const cache = new Map<string, [number, number, number]>()
function rgb(hex: string) {
  let c = cache.get(hex)
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [n >> 16, (n >> 8) & 255, n & 255]; cache.set(hex, c) }
  return c
}
export const alpha = (hex: string, a: number) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})` }
export function blend(a: string, b: string, t: number) {
  const x = rgb(a), y = rgb(b)
  return '#' + x.map((v, i) => Math.round(lerp(v, y[i], clamp(t))).toString(16).padStart(2, '0')).join('')
}

// ---------- shapes ----------

/** Smooth closed or open curve through points (Catmull-Rom). */
export function curve(c: Ctx | Path2D, pts: P[], closed = false, move = true) {
  const n = pts.length
  const at = (i: number) => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]
  if (move) c.moveTo(pts[0][0], pts[0][1])
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2)
    c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1])
  }
  if (closed) c.closePath()
}
export const shape = (pts: P[]) => { const p = new Path2D(); curve(p, pts, true); return p }
export const line = (pts: P[]) => { const p = new Path2D(); curve(p, pts); return p }

/** Centreline of a bent limb: straight bones, rounded joint. */
export function limb(a: P, j: P, b: P, round = 0.34, n = 11): P[] {
  const p = mix(j, a, round), q = mix(j, b, round), out: P[] = []
  for (let i = 0; i < 4; i++) out.push(mix(a, p, i / 4))
  for (let i = 0; i <= n; i++) { const t = i / n; out.push(mix(mix(p, j, t), mix(j, q, t), t)) }
  for (let i = 1; i <= 4; i++) out.push(mix(q, b, i / 4))
  return out
}

/** Tapered tube around a centreline; `r` gives the radius along it (0..1). Round ends. */
export function tube(pts: P[], r: (t: number) => number): Path2D {
  const n = pts.length, len = [0]
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = len[n - 1] || 1, L: P[] = [], R: P[] = []
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, w = r(len[i] / total)
    L.push([pts[i][0] - dy / d * w, pts[i][1] + dx / d * w]); R.push([pts[i][0] + dy / d * w, pts[i][1] - dx / d * w])
  }
  const path = new Path2D()
  curve(path, L)
  const cap = (c: P, from: P, w: number) => { const a = Math.atan2(from[1] - c[1], from[0] - c[0]); path.arc(c[0], c[1], w, a, a - Math.PI, true) }
  cap(pts[n - 1], L[n - 1], r(1))
  curve(path, R.reverse(), false, false)
  cap(pts[0], R[n - 1], r(0))
  path.closePath()
  return path
}

/** Point along a polyline by fraction of its length, with direction. */
export function along(pts: P[], t: number): { p: P; a: number } {
  const i = clamp(t) * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(i))
  return { p: mix(pts[k], pts[k + 1], i - k), a: Math.atan2(pts[k + 1][1] - pts[k][1], pts[k + 1][0] - pts[k][0]) }
}

/** Two-bone reach: where the elbow goes so the hand lands on its target. */
export function reach(a: P, b: P, l1: number, l2: number, side: number): P {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 2, l1 + l2 - 0.5)
  const base = Math.atan2(dy, dx), k = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
  return [a[0] + Math.cos(base + k * side) * l1, a[1] + Math.sin(base + k * side) * l1]
}

/**
 * Paints a solid with soft form shading: shadow colour first, then the same shape slid toward
 * the light in thin layers. Reads as a rounded, lit surface and costs a handful of fills.
 */
export function solid(c: Ctx, path: Path2D, base: string, dark: string, lite: string, depth: number, layers = 5) {
  c.save()
  c.fillStyle = dark; c.fill(path); c.clip(path)
  for (let i = 1; i <= layers; i++) {
    const t = i / layers
    c.save(); c.translate(-depth * t * 0.8, -depth * t * 0.55)
    c.globalAlpha = 0.42; c.fillStyle = t < 0.65 ? base : blend(base, lite, (t - 0.65) / 0.35 * 0.55); c.fill(path); c.restore()
  }
  c.restore()
}

export function glow(c: Ctx, x: number, y: number, r: number, color: string, a: number) {
  if (a <= 0.002 || r <= 0) return
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, alpha(color, a)); g.addColorStop(0.5, alpha(color, a * 0.36)); g.addColorStop(1, alpha(color, 0))
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2)
}

export function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU)
}
