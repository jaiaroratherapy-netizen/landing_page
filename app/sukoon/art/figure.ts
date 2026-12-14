import { alpha, blend, clamp, ellipse, glow, lerp, limb, line, mix, noise, rand, reach, shape, solid, Spring, TAU, tube, along, type Ctx, type P } from './core'

// A posable person. Units: one head is about 108 tall, the base of the neck is (0, 0), y points down.
// Light always comes from the upper left.

export type Hand = { x: number; y: number; /** wrist turn on top of the forearm's direction */ rot?: number; curl?: number; spread?: number; /** elbow position, when the arm is foreshortened */ ex?: number; ey?: number; /** -1 or 1: which side the thumb is on */ thumb?: number }
export type Pose = {
  breath: number; lift: number; lean: number; drop: number
  yaw: number; pitch: number; roll: number
  lids: number; smile: number; open: number; brow: number; gx: number; gy: number
  /** [screen left, screen right] */
  hands: [Hand, Hand]
  /** which arm is painted on top */
  top?: 0 | 1
  /** arms folded over each other, so both hands lie on top of the opposite arm */
  crossed?: boolean
  tremor?: number
  sway?: number
}

export type Look = {
  skin: string; skinD: string; skinL: string; hair: string; hairD: string; hairL: string; lip: string
  /** sleeves, and the whole garment unless `inner` is set */
  cloth: string; clothD: string; clothL: string; trim: string
  /** a top worn under an open shrug */
  inner?: { c: string; d: string; l: string }
  pant: string; pantD: string; pantL: string
  kind: 'curly' | 'crop'
  /** where the sleeve ends along the arm, extra shoulder width, cheek and jaw width, brow weight, stubble, how readily teeth show */
  sleeve: number; build: number; cheek: number; jaw: number; brow: number; stubble: number; grin: number
  /** extra length from the nose to the chin */
  chin: number
  /** a mole on the face, in head units */
  mole?: [number, number]
}

export const LOOKS: Record<'vanshika' | 'jai', Look> = {
  vanshika: { skin: '#A96D49', skinD: '#7B4A34', skinL: '#D29A73', hair: '#211820', hairD: '#120C11', hairL: '#5B4650', lip: '#94493F', cloth: '#E0615F', clothD: '#A93B48', clothL: '#F7978A', trim: '#F9B3A2', inner: { c: '#352B39', d: '#1C1520', l: '#665568' }, pant: '#EBD3A2', pantD: '#BF9A68', pantL: '#FBEBC9', kind: 'curly', sleeve: 0.47, build: 0, cheek: 1.045, jaw: 1.07, brow: 2.5, stubble: 0, grin: 0, chin: 0 },
  jai: { skin: '#C88E65', skinD: '#965E41', skinL: '#EBBB90', hair: '#110D10', hairD: '#0A0709', hairL: '#110D10', lip: '#A9604F', cloth: '#C4822F', clothD: '#8A5219', clothL: '#E6AE5C', trim: '#93591C', pant: '#EEDDB8', pantD: '#BC9D70', pantL: '#FCF0D3', kind: 'crop', sleeve: 0.68, build: 5, cheek: 1, jaw: 1.03, brow: 3.5, stubble: 0.1, grin: 1, chin: 8, mole: [10.5, 47.5] },
}

export const REST: Pose = {
  breath: 0.3, lift: 0, lean: 0, drop: 0, yaw: 0, pitch: 0, roll: 0, lids: 0.1, smile: 0.35, open: 0, brow: 0, gx: 0, gy: 0,
  hands: [{ x: -94, y: 196, rot: 0.1, curl: 0.28, ex: -84, ey: 120, thumb: 1 }, { x: 94, y: 196, rot: -0.1, curl: 0.28, ex: 84, ey: 120, thumb: -1 }],
}

/** Skull scale, and how far the seated lap sits above the standing hip line. */
const HEAD = 1.09, LAP = 28

const FREQ: Record<string, [number, number]> = {
  lift: [2.2, 0.72], lean: [0.8, 0.8], drop: [1.8, 0.7], yaw: [0.95, 0.9], pitch: [1.1, 0.85], roll: [0.85, 0.78],
  lids: [4, 1], smile: [1.2, 1], open: [2, 1], brow: [1.8, 1], gx: [5, 0.95], gy: [5, 0.95],
}

export class Figure {
  look: Look = LOOKS.vanshika
  standing = false
  private s = new Map<string, Spring>()
  private blinkAt = 2; private blinkT = 9; private glance: P = [0, 0]; private glanceAt = 1
  // late-arriving parts
  private hairSp = new Spring(0, 1.15, 0.28); private tipSp = new Spring(0, 0.8, 0.24); private hemSp = new Spring(0, 1.1, 0.35)
  // last solved geometry, for effects that need to touch the body
  wrist: [P, P] = [[0, 0], [0, 0]]; palm: [P, P] = [[0, 0], [0, 0]]; mouth: P = [0, -50]; nose: P = [0, -62]; chest: P = [0, 70]
  private q: Pose = REST; private faceP = new Path2D()

  reset() { this.s.clear() }

  private sp(key: string, target: number, dt: number, f: number, d: number) {
    let s = this.s.get(key)
    if (!s) { s = new Spring(target, f, d); this.s.set(key, s) }
    return s.step(target, dt)
  }

  step(p: Pose, t: number, dt: number) {
    const q = { ...p } as Pose & Record<string, number>
    for (const k in FREQ) (q as Record<string, number>)[k] = this.sp(k, (p as unknown as Record<string, number>)[k], dt, ...FREQ[k])
    const sway = p.sway ?? 1
    q.lean += (noise(t * 0.16, 1) * 2.6 + noise(t * 0.47, 2) * 0.8) * sway
    q.roll += noise(t * 0.19, 3) * 0.026 * sway; q.yaw += noise(t * 0.14, 4) * 0.055 * sway; q.pitch += noise(t * 0.17, 5) * 0.022 * sway
    if (p.tremor) { q.lean += noise(t * 17, 6) * 0.8 * p.tremor; q.roll += noise(t * 19, 7) * 0.006 * p.tremor }

    // eyes: quick glances, and blinks that close faster than they open
    if (t > this.glanceAt) { const r = rand(t); this.glance = r < 0.45 ? [0, 0] : [(rand(t + 1) - 0.5) * 0.5, (rand(t + 2) - 0.5) * 0.3]; this.glanceAt = t + 0.8 + rand(t + 3) * 2.6 }
    q.gx += this.glance[0]; q.gy += this.glance[1]
    if (t > this.blinkAt || t < this.blinkAt - 9) { this.blinkT = 0; this.blinkAt = t + (rand(t + 4) < 0.16 ? 0.32 : 2.4 + rand(t + 5) * 3.6) }
    this.blinkT += dt
    const b = this.blinkT < 0.07 ? this.blinkT / 0.07 : clamp(1 - (this.blinkT - 0.1) / 0.17)
    q.lids = Math.max(clamp(q.lids), b)

    q.hands = [0, 1].map((i) => {
      const h = p.hands[i], o: Hand = { ...h }
      const sh = p.tremor ?? 0
      o.x = this.sp('hx' + i, h.x, dt, 1.9 + i * 0.12, 0.82) + noise(t * 0.3, 10 + i) * 1.4 + noise(t * 21, 20 + i) * 0.9 * sh
      o.y = this.sp('hy' + i, h.y, dt, 1.9 + i * 0.12, 0.8) + noise(t * 0.27, 12 + i) * 1.4 + noise(t * 23, 22 + i) * 0.9 * sh
      o.rot = this.sp('hr' + i, h.rot ?? 0, dt, 2.4, 0.6) + noise(t * 0.4, 14 + i) * 0.03
      o.curl = clamp(this.sp('hc' + i, h.curl ?? 0.2, dt, 2.6, 0.9) + noise(t * 0.35, 16 + i) * 0.04)
      o.spread = this.sp('hs' + i, h.spread ?? 0.4, dt, 2.2, 0.9)
      const has = h.ex !== undefined
      const w = this.sp('ew' + i, has ? 1 : 0, dt, 1.6, 1)
      const ex = this.sp('ex' + i, h.ex ?? h.x, dt, 1.6, 0.85), ey = this.sp('ey' + i, h.ey ?? h.y, dt, 1.6, 0.85)
      const S = this.shoulder(q, i), k = reach(S, [o.x, o.y], 106, 94, i ? -1 : 1)
      o.ex = lerp(k[0], ex, w); o.ey = lerp(k[1], ey, w)
      return o
    }) as [Hand, Hand]

    this.hairSp.step(-q.yaw * 12 - q.roll * 60 - q.lean * 0.5, dt); this.tipSp.step(this.hairSp.x * 1.25, dt); this.hemSp.step(q.lean, dt)
    this.q = q
  }

  private shoulder(q: Pose, i: number): P {
    const s = i ? 1 : -1
    return [q.lean * 0.9 + s * (60 + this.look.build + q.breath * 2.2 - q.lift * 5), 27 + q.drop - q.lift * 21 - q.breath * 5 + s * q.lean * 0.05]
  }

  /** Maps a point on the head (front view, centre of the skull = 0,0) to the canvas, through yaw/pitch/roll. */
  private on = (X: number, Y: number, dz = 0): P => {
    const q = this.q
    const z = 43 * Math.sqrt(Math.max(0, 1 - (X / 45) ** 2 - (Y / 66) ** 2)) + dz
    return this.at3(X, Y, z, q)
  }
  private at3(X: number, Y: number, Z: number, q = this.q): P {
    const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw), cp = Math.cos(q.pitch), sp = Math.sin(q.pitch)
    X *= HEAD; Y *= HEAD; Z *= HEAD
    const x = X * cy + Z * sy, z = -X * sy + Z * cy, y = Y * cp + z * sp
    const hx = x, hy = y - 71 - this.look.chin * 0.75, cr = Math.cos(q.roll), sr = Math.sin(q.roll)
    return [q.lean * 1.25 + hx * cr - hy * sr + q.yaw * 5, q.drop - q.breath * 3.4 - q.lift * 5 + q.pitch * 9 + hx * sr + hy * cr]
  }

  draw(c: Ctx, mid?: () => void, held?: () => void) {
    const q = this.q, L = this.look
    this.mouth = this.on(0, 31 + L.chin * 0.3, 4); this.nose = this.on(0, 20, 12); this.chest = [q.lean * 0.7, 74 + q.drop - q.breath * 4]
    c.lineCap = 'round'; c.lineJoin = 'round'
    this.hairBack(c)
    if (this.standing) this.legsStanding(c); else { c.save(); c.translate(0, -LAP); this.legsSeated(c); c.restore() }
    this.neck(c); this.torso(c); this.head(c)
    // curls lie over the shoulders, unless something is being held up to the face
    const over = L.kind === 'curly' && !mid
    if (L.kind === 'curly' && mid) this.locks(c)
    mid?.()
    const order = (q.top ?? 1) === 1 ? [0, 1] : [1, 0]
    const arms = [0, 1].map((i) => this.armPaths(i))
    for (const i of order) {
      if (i === order[1]) held?.()
      c.save(); c.globalAlpha = 0.16; c.fillStyle = L.clothD
      c.clip(this.torsoPath()); c.translate(6, 10); c.fill(arms[i].sleeve); c.fill(arms[i].fore); c.restore()
      this.arm(c, i, arms[i])
    }
    if (over) { this.locks(c); for (const i of order) this.arm(c, i, arms[i], true) }
    if (q.crossed) { const i = order[0], h = q.hands[i], s = i ? -1 : 1, x = h.x - s * 6; c.save(); c.beginPath(); c.rect(s > 0 ? x : x - 300, -200, 300, 500); c.clip(); this.arm(c, i, arms[i], over); c.restore() }
  }

  // ---------- body ----------

  private torsoPath(): Path2D {
    const q = this.q, b = q.breath, x = q.lean, d = q.drop, st = this.standing
    const A = this.shoulder(q, 0), B = this.shoulder(q, 1), lf = q.lift * 12 + b * 3
    const hem = this.hemSp.x - q.lean
    const bw = this.look.build * 0.9, half = (S: P, s: number): P[] => {
      const top: P[] = [[x + s * 19, -9 + d - lf * 0.35], [x + s * 32, 0 + d - lf * 0.8], [S[0] - s * 5, S[1] - 17], [S[0] + s * 13, S[1] - 9], [S[0] + s * 18, S[1] + 12], [x * 0.9 + s * (60 + bw + b * 4), 70 + d], [x * 0.7 + s * (53 + bw + b * 5.5), (st ? 138 : 118) + d * 0.7], [x * 0.3 + s * (55 + bw + b * 3), (st ? 184 : 160) + d * 0.4]]
      return st
        ? [...top, [x * 0.2 + s * 62, 226], [hem * 1.2 + s * 69, 300], [hem * 2.4 + s * 75, 372]]
        : [...top, [s * 70, 192], [s * 99, 221], [s * 93, 246], [s * 46, 260]]
    }
    const r = half(B, 1), l = half(A, -1).reverse()
    const base: P[] = st ? [[hem * 2.6, 379]] : [[0, 264]]
    return shape([...r, ...base, ...l, [x, 14 + d]])
  }

  /** The open front of the shrug, one side. */
  private shrug(s: number): Path2D {
    const q = this.q, x = q.lean, d = q.drop, b = q.breath, w = Math.sin(this.hemSp.x * 0.12) * 2
    return shape([[x + s * 17, -14 + d], [x + s * 25, 8 + d], [x + s * 32, 44 + d], [x * 0.9 + s * (37 + b * 3), 88 + d], [x * 0.7 + s * (41 + b * 3), 128 + d * 0.7], [x * 0.6 + s * 47 + w, 156 + d * 0.5], [x * 0.6 + s * 70 + w, 152 + d * 0.5], [x + s * 96, 120], [x + s * 104, 20 + d], [x + s * 70, -22 + d]])
  }

  private torso(c: Ctx) {
    const q = this.q, L = this.look, p = this.torsoPath(), x = q.lean, d = q.drop, b = q.breath, m = L.inner ?? { c: L.cloth, d: L.clothD, l: L.clothL }
    solid(c, p, m.c, m.d, m.l, 17, 6)
    c.save(); c.clip(p)
    glow(c, x - 34, 58 + d - b * 5, 74, m.l, 0.34 + b * 0.16)
    glow(c, x + 52, 150 + d, 80, m.d, 0.5)
    // folds open and close with the ribs
    const f = (pts: P[], w = 2, a = 0.4) => { c.lineWidth = w; c.strokeStyle = alpha(m.d, a); c.stroke(line(pts)) }
    f([[x - 52, 74 + d], [x - 38, 92 + d + b * 5], [x - 25, 100 + d + b * 7]], 2.4, 0.4 - b * 0.16)
    f([[x + 52, 74 + d], [x + 36, 94 + d + b * 5], [x + 22, 103 + d + b * 7]], 2.4, 0.5 - b * 0.18)
    f([[x * 0.6 - 46, 150], [x * 0.5 - 22, 163 + b * 3], [x * 0.5 + 8, 164]], 2.2, 0.36)
    f([[x * 0.6 + 48, 140], [x * 0.5 + 24, 158 + b * 3], [x * 0.4 - 4, 172]], 2.2, 0.4)
    const st = this.standing, h = this.hemSp.x - q.lean
    if (st) for (const k of [-44, -17, 14, 42]) f([[k * 0.7, 206], [k * 0.95 + h, 290], [k * 1.2 + h * 2.4, 378]], 3, 0.28)
    else {
      f([[-40, 168], [-58, 198], [-92, 216]], 3, 0.34); f([[40, 168], [62, 200], [92, 218]], 3, 0.42)
      f([[-14, 178], [-20, 222], [-44, 258]], 2.4, 0.26); f([[16, 178], [24, 222], [40, 258]], 2.4, 0.3)
    }
    const hem: P[] = st ? [[h * 2.4 - 82, 362], [h * 2.4, 371], [h * 2.4 + 82, 362]] : [[-100, 236], [-48, 253], [0, 257], [48, 253], [100, 236]]
    if (L.inner) this.shrugOver(c, hem); else this.kurta(c, hem)
    c.restore()
  }

  /** Band collar, long placket, wooden buttons and a chest pocket. */
  private kurta(c: Ctx, hem: P[]) {
    const q = this.q, L = this.look, x = q.lean, d = q.drop, b = q.breath, seam = alpha(L.trim, 0.75)
    c.strokeStyle = seam; c.lineWidth = 1.8; c.stroke(line(hem))
    const pl = shape([[x - 7, 10 + d], [x + 7, 10 + d], [x * 0.9 + 7, 90 + d], [x * 0.9, 93 + d], [x * 0.9 - 7, 90 + d]])
    c.fillStyle = alpha(L.clothL, 0.2); c.fill(pl); c.strokeStyle = seam; c.lineWidth = 1.5; c.stroke(pl)
    for (let i = 0; i < 4; i++) {
      const y = 27 + i * 17 + d - b * 1.5, bx = x * (1 - i * 0.03)
      c.fillStyle = alpha(L.clothD, 0.5); ellipse(c, bx + 0.8, y + 1.1, 3, 3); c.fill(); c.fillStyle = '#7A4A2C'; ellipse(c, bx, y, 2.8, 2.8); c.fill(); c.fillStyle = '#D9A878'; ellipse(c, bx - 0.7, y - 0.8, 1, 0.9); c.fill()
    }
    const px = x * 0.9 + 37, py = 58 + d - b * 4
    c.strokeStyle = seam; c.lineWidth = 2.2; c.stroke(line([[px - 15, py - 1], [px, py], [px + 15, py + 2]])); c.lineWidth = 1.2; c.stroke(line([[px - 15, py + 4], [px, py + 5], [px + 15, py + 7]]))
    c.fillStyle = '#2B2440'; ellipse(c, px - 13, py - 6, 3, 3); c.fill()
    for (const s of [-1, 1]) {
      const band = shape([[x + s * 20, -18 + d], [x + s * 26, -9 + d], [x + s * 17, 8 + d], [x + s * 2, 21 + d], [x + s * 1, 12 + d], [x + s * 11, 1 + d]])
      solid(c, band, L.cloth, L.clothD, L.clothL, 3, 4); c.strokeStyle = seam; c.lineWidth = 1.2; c.stroke(band)
    }
  }

  /** V-neck with sequins and tone-on-tone embroidery, under an open knitted shrug. */
  private shrugOver(c: Ctx, hem: P[]) {
    const q = this.q, L = this.look, n = L.inner!, x = q.lean, d = q.drop, b = q.breath
    const v = shape([[x - 24, -16 + d], [x - 17, 8 + d], [x - 7, 24 + d], [x, 31 + d], [x + 7, 24 + d], [x + 17, 8 + d], [x + 24, -16 + d]])
    solid(c, v, L.skin, L.skinD, L.skinL, 5, 4)
    c.strokeStyle = alpha(L.skinD, 0.45); c.lineWidth = 1.8; c.stroke(line([[x - 17, 1 + d], [x - 4, 8 + d]])); c.stroke(line([[x + 17, 1 + d], [x + 4, 8 + d]]))
    // embroidery: little sprigs that move with the cloth
    c.strokeStyle = alpha(n.l, 0.5); c.lineWidth = 1.2
    for (let i = 0; i < 46; i++) { const ex = (rand(i + 3) - 0.5) * 170, ey = 54 + rand(i + 60) * (this.standing ? 300 : 190), o = x * clamp(1 - ey / 220) , y = ey + d * clamp(1 - ey / 200) - b * 3 * clamp(1 - ey / 160); c.beginPath(); c.moveTo(ex + o, y + 5); c.quadraticCurveTo(ex + o + 3, y, ex + o, y - 5); c.moveTo(ex + o + 1, y); c.lineTo(ex + o + 5, y - 3); c.moveTo(ex + o + 1, y + 1); c.lineTo(ex + o - 4, y - 2); c.stroke() }
    // sequins catch the light as the chest rises
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1, t = (i >> 1) / 14, row = i % 3, px = x + s * lerp(21, 1.5, t) + s * row * 2, py = lerp(0, 35, t ** 0.85) + row * 4.5 + d, a = 0.35 + 0.55 * Math.abs(Math.sin(i * 2.4 + b * 5 + q.lean * 0.5)); c.fillStyle = alpha('#D9CFE0', a); ellipse(c, px, py, 1.7, 1.5); c.fill() }
    c.strokeStyle = alpha(n.l, 0.7); c.lineWidth = 3; c.setLineDash([1, 6]); c.stroke(line(hem)); c.setLineDash([])
    for (const s of [-1, 1]) {
      const p = this.shrug(s)
      c.save(); c.translate(-s * 4, 5); c.fillStyle = alpha(n.d, 0.5); c.fill(p); c.restore()
      solid(c, p, L.cloth, L.clothD, L.clothL, 9, 5)
      c.save(); c.clip(p); this.knit(c, x + s * 60, 62 + d - b * 4, 52, 96); c.restore()
      c.strokeStyle = alpha(L.trim, 0.85); c.lineWidth = 3.4; c.stroke(line([[x + s * 18, -12 + d], [x + s * 26, 8 + d], [x + s * 33, 44 + d], [x * 0.9 + s * (38 + b * 3), 88 + d], [x * 0.7 + s * (42 + b * 3), 128 + d * 0.7], [x * 0.6 + s * 49, 153 + d * 0.5], [x * 0.6 + s * 72, 150 + d * 0.5]]))
    }
  }

  /** Open-work knit: rows of small holes. */
  private knit(c: Ctx, x: number, y: number, w: number, h: number) {
    c.fillStyle = alpha(this.look.clothD, 0.4)
    for (let j = -h; j <= h; j += 10) for (let i = -w; i <= w; i += 9) { const o = (Math.round(j / 10) % 2) * 4.5; ellipse(c, x + i + o, y + j, 1.5, 2.1, 0.4); c.fill() }
  }

  private neck(c: Ctx) {
    const q = this.q, L = this.look, top = this.at3(0, 34, -4), x = q.lean, d = q.drop
    const p = tube([top, [lerp(top[0], x, 0.5), lerp(top[1], d, 0.5)], [x, 6 + d]], (t) => 18 + t * t * 6)
    solid(c, p, L.skin, L.skinD, L.skinL, 8)
    c.save(); c.clip(p)
    c.fillStyle = alpha(L.skinD, 0.62); const ch = this.at3(2, 47 + L.chin, 10); ellipse(c, ch[0] + 4, ch[1] + 1, 31, 17, q.roll); c.fill()
    c.strokeStyle = alpha(L.skinD, 0.45); c.lineWidth = 2; c.stroke(line([[x - 15, 1 + d], [x - 4, 11 + d]])); c.stroke(line([[x + 15, 1 + d], [x + 4, 11 + d]]))
    c.restore()
  }

  private legsSeated(c: Ctx) {
    const L = this.look, b = this.q.breath
    const foot = (x: number, y: number, s: number) => {
      const p = shape([[x - s * 18, y - 8], [x + s * 4, y - 12], [x + s * 26, y - 7], [x + s * 36, y + 3], [x + s * 28, y + 10], [x, y + 11], [x - s * 18, y + 8]])
      solid(c, p, L.skin, L.skinD, L.skinL, 6)
      c.strokeStyle = alpha(L.skinD, 0.55); c.lineWidth = 1.2
      for (let i = 0; i < 3; i++) c.stroke(line([[x + s * (27 + i * 2.4), y - 3 + i * 4], [x + s * (34 - i), y - 2 + i * 4]]))
    }
    const leg = (s: number) => {
      const p = tube(limb([s * 34, 236], [s * 148, 262 - b * 0.8], [-s * 12, 297], 0.3, 14), (t) => t < 0.45 ? 39 - t * 18 : 31 - (t - 0.45) * 28)
      solid(c, p, L.pant, L.pantD, L.pantL, 13)
      c.save(); c.clip(p); c.strokeStyle = alpha(L.pantD, 0.5); c.lineWidth = 2
      c.stroke(line([[s * 118, 238], [s * 134, 254], [s * 132, 276]])); c.stroke(line([[s * 104, 240], [s * 116, 258], [s * 112, 280]])); c.restore()
    }
    foot(56, 299, 1); leg(-1); foot(-56, 301, -1); leg(1)
  }

  private legsStanding(c: Ctx) {
    const L = this.look, q = this.q, k = q.drop
    for (const s of [-1, 1]) {
      const ank: P = [s * 33, 560], hip: P = [q.lean * 0.15 + s * 29, 240 + k * 0.5], knee: P = [s * (34 + k * 0.28) + q.lean * 0.1, 400 + k * 0.35]
      const f = shape([[ank[0] - s * 13, 556], [ank[0] + s * 9, 556], [ank[0] + s * 19, 572], [ank[0] + s * 24, 586], [ank[0] + s * 10, 593], [ank[0] - s * 11, 591], [ank[0] - s * 15, 574]])
      solid(c, f, L.skin, L.skinD, L.skinL, 6)
      c.strokeStyle = alpha(L.skinD, 0.5); c.lineWidth = 1.2
      for (let i = 0; i < 4; i++) c.stroke(line([[ank[0] + s * (i * 6.4 - 4), 583], [ank[0] + s * (i * 6.9 - 4), 590]]))
      const p = tube(limb(hip, knee, ank, 0.3), (t) => 32 - t * 15 + Math.sin(t * Math.PI * 2 + 2.6) * 1.6)
      solid(c, p, L.pant, L.pantD, L.pantL, 11)
      c.save(); c.clip(p); c.strokeStyle = alpha(L.pantD, 0.42); c.lineWidth = 2
      for (let i = 0; i < 4; i++) c.stroke(line([[ank[0] - 19, 520 + i * 10], [ank[0], 525 + i * 10], [ank[0] + 19, 519 + i * 10]])); c.restore()
    }
  }

  // ---------- arms & hands ----------

  private armPaths(i: number) {
    const q = this.q, h = q.hands[i], S = this.shoulder(q, i), pts = limb(S, [h.ex!, h.ey!], [h.x, h.y], 0.36)
    const n = pts.length, L = this.look, cut = Math.round(n * L.sleeve), from = Math.floor(n * Math.min(0.5, L.sleeve - 0.2)), short = L.sleeve < 0.6
    const R = (t: number) => (short ? 16.5 : 14.5) - t * (short ? 7 : 5), st = Math.min(n - 5, cut + 3), t0 = (st - from) / (n - from)
    return { pts, cut, front: tube(pts.slice(st), (t) => R(lerp(t0, 1, t))), fore: tube(pts.slice(from), R), sleeve: tube(pts.slice(0, cut), (t) => 20 + L.build * 0.2 - t * (short ? -1.2 : 2.2) + Math.sin(t * Math.PI) * 0.9) }
  }

  private arm(c: Ctx, i: number, a: ReturnType<Figure['armPaths']>, front = false) {
    const L = this.look, h = this.q.hands[i], s = i ? 1 : -1, n = a.pts.length
    const dir = Math.atan2(h.y - a.pts[n - 4][1], h.x - a.pts[n - 4][0]) + h.rot!
    this.wrist[i] = [h.x, h.y]; this.palm[i] = [h.x + Math.cos(dir) * 26, h.y + Math.sin(dir) * 26]
    solid(c, front ? a.front : a.fore, L.skin, L.skinD, L.skinL, 6)
    this.hand(c, h.x, h.y, dir, h.curl!, h.spread!, h.thumb ?? s)
    if (front) return
    solid(c, a.sleeve, L.cloth, L.clothD, L.clothL, 10)
    c.save(); c.clip(a.sleeve)
    if (L.inner) { const m = along(a.pts, L.sleeve / 2).p; this.knit(c, m[0], m[1], 44, 70) }
    const cuff = along(a.pts, (a.cut - 1.1) / (n - 1)), el = along(a.pts, 0.5)
    c.strokeStyle = alpha(L.trim, L.inner ? 0.9 : 0.75); c.lineWidth = L.inner ? 6 : 2.4
    const nx = -Math.sin(cuff.a), ny = Math.cos(cuff.a)
    c.stroke(line([[cuff.p[0] + nx * 26, cuff.p[1] + ny * 26], [cuff.p[0] + Math.cos(cuff.a) * 5, cuff.p[1] + Math.sin(cuff.a) * 5], [cuff.p[0] - nx * 26, cuff.p[1] - ny * 26]]))
    // the cloth bunches on the inside of the elbow
    const bx = (a.pts[0][0] + h.x) / 2 - el.p[0], by = (a.pts[0][1] + h.y) / 2 - el.p[1], bl = Math.hypot(bx, by) || 1, bent = clamp(bl / 60)
    c.strokeStyle = alpha(L.clothD, 0.5 * bent); c.lineWidth = 2
    if (!L.inner) for (let k = -1; k <= 1; k++) { const g = along(a.pts, 0.5 + k * 0.05); c.stroke(line([[g.p[0] + bx / bl * 2, g.p[1] + by / bl * 2], [g.p[0] + bx / bl * 22 + k * 2, g.p[1] + by / bl * 22]])) }
    c.restore()
    // blend the sleeve head into the shoulder so there is no seam ring
    const S = a.pts[0]; c.save(); c.clip(this.torsoPath()); if (L.inner) c.clip(this.shrug(s)); const lit = blend(L.cloth, L.clothL, i ? 0.2 : 0.34); for (const [dx, dy, r, o] of [[2, -6, 30, 0.8], [14, 6, 30, 0.85], [17, 24, 26, 0.5]]) glow(c, S[0] - s * dx, S[1] + dy, r, lit, o); c.restore()
  }

  private hand(c: Ctx, x: number, y: number, dir: number, curl: number, spread: number, th: number) {
    const L = this.look
    const ca = Math.cos(dir), sa = Math.sin(dir)
    const w = (a: number, b: number): P => [x + a * ca - b * sa, y + a * sa + b * ca] // world space keeps the light consistent
    const LEN = [24, 29, 27.5, 21], k = 1 - curl
    const finger = (i: number) => {
      const o = (i - 1.5) * 6.5 * th * -1, an = (i - 1.5) * -th * (0.05 + spread * 0.13) * k
      const len = LEN[i] * lerp(1, 0.4, curl), bx = 27 - Math.abs(i - 1.4) * 1.6
      const m = w(bx + Math.cos(an) * len * 0.55, o + Math.sin(an) * len * 0.55), e = w(bx + Math.cos(an) * len - curl * 3, o + Math.sin(an * 1.15) * len)
      return tube([w(bx - 7, o * 0.96), m, e], (t) => 4.9 + curl * 1.1 - t * 1.25)
    }
    const order = th > 0 ? [3, 2, 1, 0] : [3, 2, 1, 0]
    const thumb = tube(limb(w(4, th * 9), w(17, th * (17 + spread * 2 - curl * 3)), w(lerp(33, 29, curl), th * lerp(17 + spread * 4, 5, curl)), 0.5, 6), (t) => 6.2 - t * 1.9)
    if (curl < 0.55) solid(c, thumb, L.skin, L.skinD, L.skinL, 3, 4)
    for (const i of order) { const p = finger(i); solid(c, p, L.skin, L.skinD, L.skinL, 3, 4); c.strokeStyle = alpha(L.skinD, 0.5); c.lineWidth = 0.8; c.stroke(p) }
    const palm = shape([w(-6, -9.5), w(8, -12.5), w(24, -13.6), w(31, -8), w(32, 0), w(31, 8), w(24, 13.6), w(8, 12.5), w(-6, 9.5)])
    solid(c, palm, L.skin, L.skinD, L.skinL, 6, 5)
    c.fillStyle = alpha(L.skinD, 0.2 + curl * 0.2)
    for (let i = 0; i < 4; i++) { const g = w(27 - Math.abs(i - 1.4) * 1.6, (i - 1.5) * 6.4 * th * -1); ellipse(c, g[0] + 0.8, g[1] + 0.8, 2.5, 2); c.fill() }
    if (curl >= 0.55) { solid(c, thumb, L.skin, L.skinD, L.skinL, 3, 4); c.strokeStyle = alpha(L.skinD, 0.5); c.lineWidth = 0.8; c.stroke(thumb) }
  }

  // ---------- head ----------

  /** One springy curl: a coil that tightens toward the tip and lags behind the head. */
  private curl(c: Ctx, a: P, dx: number, len: number, w: number, seed: number) {
    const L = this.look, pts: P[] = [], hi: P[] = [], turns = len / 25, sw = this.hairSp.x, tip = this.tipSp.x
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, swing = lerp(0, lerp(sw, tip, t), t), amp = w * (0.35 + 0.5 * t), ph = t * turns * TAU + seed * 1.7
      const x = a[0] + dx * Math.sin(t * Math.PI * 0.55) + swing + Math.sin(ph) * amp, y = a[1] + t * len + Math.cos(ph) * amp * 0.25
      pts.push([x, y]); hi.push([x - w * 0.32, y - 1])
    }
    const p = tube(pts, (t) => w * (0.85 - t * 0.6))
    solid(c, p, blend(L.hair, L.hairL, rand(seed) * 0.16), L.hairD, L.hairL, w * 0.35, 3)
    c.strokeStyle = alpha(L.hairL, 0.5 + rand(seed + 5) * 0.35); c.lineWidth = 1.2
    for (let k = 1; k < 24; k += 6) c.stroke(line(hi.slice(k, k + 4)))
  }

  private hairBack(c: Ctx) {
    const L = this.look, sw = this.hairSp.x, tip = this.tipSp.x, d = this.q.drop, x = this.q.lean
    if (L.kind !== 'curly') return
    const e = (X: number, Y: number) => this.at3(X, Y, -12), pts: P[] = [e(-4, -62), e(-30, -56), e(-50, -34), e(-59, -8), [x - 73 + sw * 0.4, -36 + d], [x - 80 + sw * 0.8, 2 + d], [x - 72 + tip, 44 + d], [x - 40 + tip, 66 + d], [x + 40 + tip, 66 + d], [x + 74 + tip, 42 + d], [x + 82 + sw * 0.8, 0 + d], [x + 74 + sw * 0.4, -38 + d], e(60, -10), e(50, -36), e(28, -57)]
    const p = shape(pts); solid(c, p, L.hair, L.hairD, L.hairL, 7)
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = -92 + i * 11, o = 50 + Math.sin(i * 0.42) * 22; this.curl(c, [x + s * o + sw * 0.2, y + d + this.q.yaw * s * 4], s * (5 + rand(i) * 9), 54 + rand(i + 4) * 34, 8.5, i * 2 + (s > 0 ? 1 : 0)) }
  }

  /** The curls that fall forward over the shoulders. */
  private locks(c: Ctx) {
    const at = (X: number, Y: number) => this.at3(X, Y, 12)
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const k = [5, 3, 0, 4, 1, 2][i], a = at(s * (43 + (k % 3) * 4.5), -24 + k * 8)
      this.curl(c, a, s * (4 - k * 1.5), 118 + rand(k + (s > 0 ? 9 : 0)) * 34 - k * 5, 8.2, 40 + k * 2 + (s > 0 ? 1 : 0))
    }
  }

  private head(c: Ctx) {
    const q = this.q, L = this.look, on = this.on, at = (x: number, y: number, z: number) => this.at3(x, y, z)
    const ear = (s: number) => {
      const e = at(s * 41, 5, -6), vis = 1 - clamp(q.yaw * s * 1.6)
      if (vis <= 0.05) return
      const p = new Path2D(); p.ellipse(e[0], e[1], 7.5 * vis + 1, 12.5, q.roll + s * 0.12, 0, TAU)
      solid(c, p, L.skin, L.skinD, L.skinL, 4, 4)
      c.strokeStyle = alpha(L.skinD, 0.7); c.lineWidth = 1.4; c.beginPath(); c.ellipse(e[0] + s, e[1], 3.6 * vis, 7.4, q.roll, -2.4, 1.7); c.stroke()
    }
    ear(-1); ear(1)

    const R: P[] = [[25, -50], [39, -27], [41.5, -2], [38.5, 20], [29, 37.5], [14, 49.5]], jaw = L.jaw
    const zOf = (y: number) => y > 0 ? y * 0.34 : 0
    const edge = (x: number, y: number): P => { if (y > 12) y += L.chin * ((y - 12) / 40); const p = at(0, y, zOf(y)); const cr = Math.cos(q.roll), sr = Math.sin(q.roll); const w = x * HEAD * (y > 15 ? jaw : y > -30 ? L.cheek : 1); return [p[0] + w * cr, p[1] + w * sr] }
    const face = shape([edge(0, -55), ...R.map(([x, y]) => edge(x, y)), edge(0, 52.5), ...[...R].reverse().map(([x, y]) => edge(-x, y))])
    this.faceP = face
    solid(c, face, L.skin, L.skinD, L.skinL, 11, 7)
    c.save(); c.clip(face)
    let g = on(-21, 14); glow(c, g[0], g[1], 26, '#D65C4C', 0.2 + q.smile * 0.1); g = on(22, 14); glow(c, g[0], g[1], 24, '#C24A44', 0.2 + q.smile * 0.08)
    g = on(-12, -26); glow(c, g[0], g[1], 30, L.skinL, 0.45)
    for (const s of [-1, 1]) { g = on(s * 16, -6); glow(c, g[0], g[1], 21, L.skinD, 0.36) }
    if (L.stubble) this.beard(c)
    c.restore()

    this.eye(c, -1); this.eye(c, 1)

    // brows
    for (const s of [-1, 1]) {
      const r = q.brow * 4.5, w = Math.max(0, -q.brow) * 4
      const p = tube([on(s * 8.5, -17.6 - r * 1.1 + w * 0.5), on(s * 18, -21.4 - r + w * 0.5), on(s * 28, -16 - r * 0.6 + w * 0.2)], (t) => L.brow * (1 - t * 0.55))
      c.fillStyle = alpha(L.hair, 0.9); c.fill(p)
    }

    // nose: modelled by its shadow side, base and a small highlight
    c.fillStyle = alpha(L.skinD, 0.3); c.fill(shape([on(3, -9, 2), on(6.5, 6, 3), on(10, 17, 2), on(6, 21, 4), on(2, 17, 11), on(2, 4, 6)]))
    c.strokeStyle = alpha(L.skinD, 0.95); c.lineWidth = 1.9
    c.stroke(line([on(-8.8, 17, 2), on(-8, 20.5, 3), on(-4, 20.6, 6), on(0, 23, 8), on(4, 20.6, 6), on(8, 20.5, 3), on(8.8, 17, 2)]))
    g = on(-1.5, 14, 12); glow(c, g[0], g[1], 7.5, '#FFE3C2', 0.5)

    this.lips(c)
    if (L.mole) { const m = on(L.mole[0], L.mole[1] + q.open * 2 + (L.grin ? clamp((q.smile - 0.42) / 0.14) * 2.5 : 0)); c.fillStyle = alpha(L.skinD, 0.45); ellipse(c, m[0], m[1], 2, 2); c.fill(); c.fillStyle = '#3A211C'; ellipse(c, m[0], m[1], 1.35, 1.35); c.fill() }
    this.hairFront(c, edge)
  }

  private eye(c: Ctx, s: number) {
    const q = this.q, L = this.look, on = this.on, shut = clamp(q.lids), sq = q.smile * 0.9
    const up = lerp(-7, 2.6, shut), lo = lerp(4.4 - sq, 3.2, shut)
    const In: P = on(s * 9, 0.8), Out: P = on(s * 26.5, -1.2 + shut)
    const top = [In, on(s * 13.5, up * 0.82), on(s * 18.5, up), on(s * 23.5, up * 0.66), Out], bot = [on(s * 22.5, lo * 0.75), on(s * 17.5, lo), on(s * 12.5, lo * 0.72)]
    if (shut < 0.93) {
      const p = shape([...top, ...bot])
      c.save(); c.clip(p)
      c.fillStyle = '#F8EEE2'; c.fill(p)
      const i = on(s * 17.6 + q.gx * 6 + q.yaw * 3, -0.8 + q.gy * 4 + q.pitch * 2), n = 5.9
      const gr = c.createRadialGradient(i[0], i[1] + 1.5, 0.5, i[0], i[1], n); gr.addColorStop(0, '#8A5030'); gr.addColorStop(0.7, '#4A2517'); gr.addColorStop(1, '#23110D')
      c.fillStyle = gr; ellipse(c, i[0], i[1], n, n); c.fill()
      c.fillStyle = '#120809'; ellipse(c, i[0], i[1], 2.6, 2.6); c.fill()
      c.fillStyle = 'rgba(255,255,255,.94)'; ellipse(c, i[0] - 2, i[1] - 2.2, 1.6, 1.6); c.fill(); c.fillStyle = 'rgba(255,255,255,.4)'; ellipse(c, i[0] + 2, i[1] + 2, 0.9, 0.9); c.fill()
      c.fillStyle = 'rgba(50,20,24,.28)'; c.fill(tube(top, () => 2.6)) // shadow of the upper lid
      c.restore()
    }
    c.strokeStyle = L.hair; c.lineWidth = L.kind === 'curly' ? 2.4 : 1.8; c.stroke(line(top))
    const lash = L.kind === 'curly' ? 3 : 0
    c.lineWidth = 1.3
    for (let k = 0; k < lash; k++) { const a = on(s * (22.6 + k * 1.9), lerp(up * (0.7 - k * 0.18), 2 - k * 0.5, shut)), b = on(s * (25.6 + k * 2), lerp(up * (0.95 - k * 0.2) - 1.6, 5.2 - k, shut)); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke() }
    c.strokeStyle = alpha(L.skinD, 0.75 * (1 - shut * 0.4)); c.lineWidth = 1.3; c.stroke(line([on(s * 11, up * 0.8 - 3), on(s * 18.5, up - 3.8), on(s * 25.5, up * 0.6 - 3)]))
    c.strokeStyle = alpha(L.skinD, 0.2); c.lineWidth = 1.1; c.stroke(line([on(s * 12, 7), on(s * 18, 8.4), on(s * 24, 6.4)]))
  }

  private lips(c: Ctx) {
    const q = this.q, L = this.look, on = this.on, o = clamp(q.open), gr = L.grin * clamp((q.smile - 0.42) / 0.14) * clamp(1 - o * 4)
    const w = lerp(12.5 + q.smile * 3.4 + gr * 3, 6.4, o), sm = (q.smile * 3.6 + gr * 1.8) * (1 - o), y = 33 + L.chin * 0.3 - gr * 1.5, gap = o * 3.4, up = gap + gr * 0.8, dn = gap + gr * 7
    const upper = [on(-w, y - sm), on(-w * 0.5, y - 3.2 - up + gr), on(-2.2, y - 3.7 - up + gr), on(0, y - 2.9 - up + gr), on(2.2, y - 3.7 - up + gr), on(w * 0.5, y - 3.2 - up + gr), on(w, y - sm)]
    const mt = [on(w * 0.5, y + sm * 0.12 - gap * 0.75), on(0, y + 0.5 + sm * 0.2 - gap * 0.8), on(-w * 0.5, y + sm * 0.12 - gap * 0.75)]
    const mb = [on(w * 0.55, y + sm * 0.12 + dn * 0.72), on(0, y + 0.5 + sm * 0.2 + dn * 0.86), on(-w * 0.55, y + sm * 0.12 + dn * 0.72)]
    const lower = [on(-w, y - sm), on(-w * 0.58, y + 4.6 + dn * 0.86), on(0, y + 5.8 + dn), on(w * 0.58, y + 4.6 + dn * 0.86), on(w, y - sm)]
    const inside = shape([on(-w * 0.94, y - sm * 0.85), ...[...mt].reverse(), on(w * 0.94, y - sm * 0.85), ...mb])
    if (o > 0.04 || gr > 0.05) { c.fillStyle = '#3A1218'; c.fill(inside) }
    if (gr > 0.05) {
      c.save(); c.clip(inside); c.fillStyle = '#FBF4EA'; c.fill(shape([on(-w, y - sm - 2), on(0, y - 2), on(w, y - sm - 2), on(w * 0.6, y + 4.4 * gr), on(0, y + 5.9 * gr), on(-w * 0.6, y + 4.4 * gr)]))
      c.strokeStyle = 'rgba(140,100,90,.28)'; c.lineWidth = 0.7; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(...on(i * 3.5 + 1.7, y - 2)); c.lineTo(...on(i * 3.4 + 1.7, y + 6)); c.stroke() } c.restore()
    }
    c.fillStyle = L.lip; c.fill(shape([...upper, ...mt])); c.fillStyle = blend(L.lip, '#E0827A', 0.3); c.fill(shape([...lower, ...mb]))
    c.strokeStyle = alpha('#4A1A1E', 0.75 * (1 - o) * (1 - gr)); c.lineWidth = 1.5; c.stroke(line([on(-w - 0.8, y - sm - 0.6), on(-w * 0.5, y + sm * 0.14), on(0, y + 0.6 + sm * 0.25), on(w * 0.5, y + sm * 0.14), on(w + 0.8, y - sm - 0.6)]))
    const g = on(-2, y + 4 + dn); glow(c, g[0], g[1], 5, '#FFD9C8', 0.4)
    // smile lines, and the hollow under the lip
    for (const s of [-1, 1]) { c.strokeStyle = alpha(L.skinD, (L.kind === 'curly' ? 0.1 : 0.16) + gr * 0.2); c.lineWidth = 1.6; c.stroke(line([on(s * 11, 19), on(s * (w + 4.5), 25), on(s * (w + 5), 33)])) }
    c.strokeStyle = alpha(L.skinD, 0.4); c.lineWidth = 1.6; c.stroke(line([on(-5, 42.5 + L.chin * 0.45 + gap + gr * 3), on(0, 43.5 + L.chin * 0.45 + gap + gr * 3), on(5, 42.5 + L.chin * 0.45 + gap + gr * 3)]))
  }

  private beard(c: Ctx) {
    const L = this.look, on = this.on, a = (x: number, y: number) => this.at3(x, y, y * 0.34)
    c.fillStyle = alpha(L.hair, L.stubble)
    c.fill(shape([a(-46, -4), on(-36, 12), on(-28, 25), on(-17, 26.5), on(-8, 25.4), on(0, 26.6), on(8, 25.4), on(17, 26.5), on(28, 25), on(36, 12), a(46, -4), a(46, 40), a(20, 62 + L.chin), a(-20, 62 + L.chin), a(-46, 40)]))
    c.fillStyle = alpha(L.skin, 0.45); c.fill(shape([on(-13, 36), on(-7, 32), on(0, 31.6), on(7, 32), on(13, 36), on(7, 42), on(0, 43), on(-7, 42)]))
  }

  private hairFront(c: Ctx, edge: (x: number, y: number) => P) {
    const L = this.look, on = this.on, sw = this.hairSp.x
    const up = (x: number, y: number, k: number): P => [edge(x, y)[0] + sw * k, edge(0, y)[1]]
    if (L.kind === 'curly') {
      // a side part, with loose waves lifting off it on both sides
      for (const s of [-1, 1]) {
        const o = -9, p = shape([on(o, -40, 1), edge(o * 0.9, -59), edge(o + s * 17, -66), up(s * 40, -55, 0.05), edge(s * 54, -34), edge(s * 58, -12), edge(s * 54, 10), edge(s * 46, 20), edge(s * 42, 6), on(s * 38, -12), on(s * (s > 0 ? 31 : 33), -25), on(o + s * 15, -35)])
        solid(c, p, L.hair, L.hairD, L.hairL, 5, 5)
        c.save(); c.clip(p)
        for (let i = 0; i < 7; i++) {
          c.strokeStyle = alpha(L.hairL, (s < 0 ? 0.75 : 0.5) - i * 0.04); c.lineWidth = 1.4
          const w = Math.sin(i * 2.1) * 2.5
          c.stroke(line([on(o + s, -42 - i * 2.6, 2), edge(o + s * (18 + i * 2), -46 - i * 2.6 + w), edge(s * (34 + i * 2.4), -36 - i * 2.4 - w), edge(s * (41 + i * 2.2) + w, -18 - i), edge(s * (43 + i * 2) - w, 0), edge(s * (45 + i * 1.6) + w, 18)]))
        }
        c.restore()
      }
      c.strokeStyle = alpha(L.skinD, 0.75); c.lineWidth = 1.3; c.stroke(line([on(-9, -40, 2), edge(-8, -58)]))
      return
    }
    // Short crop, cut close, plain black: one piece from sideburn to sideburn, following the skull. The hairline is high,
    // climbs toward the parting side and turns a square corner at the temple.
    const inner = (x: number, y: number): P => { // never slides past the edge of the head when it turns away
      const p = on(x, y), e = edge(Math.sign(x) * 37.6, y); return [x < 0 ? Math.max(p[0], e[0]) : Math.min(p[0], e[0]), p[1]]
    }
    const top: P[] = [[-44, -22], [-43.5, -36], [-37, -49], [-25, -58], [-9, -63.5], [8, -65], [23, -61.5], [35, -52], [42.5, -38], [44, -22]]
    const front: P[] = [[-36.5, -17], [-34.5, -27], [-28, -34], [-15, -38.5], [0, -41.5], [15, -43], [26, -41], [32, -34], [35.5, -22]]
    const p = shape([edge(-41.3, 9), edge(-43, -8), ...top.map(([x, y]) => edge(x, y)), edge(43, -8), edge(41.3, 9), inner(39.6, 6), inner(37.6, -4), inner(36.6, -11), ...[...front].reverse().map(([x, y]) => inner(x, y)), inner(-36.6, -11), inner(-37.6, -4), inner(-39.6, 6)])
    c.fillStyle = L.hair; c.fill(p)
  }
}
