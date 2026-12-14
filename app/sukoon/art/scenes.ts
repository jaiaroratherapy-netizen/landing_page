import { alpha, clamp, ease, ellipse, glow, lerp, noise, ramp, shape, solid, TAU, line, type Ctx, type P } from './core'
import { REST, type Figure, type Pose } from './figure'
import { Drift, type Sky } from './world'

export type SceneId = 'breathe' | 'hug' | 'hum' | 'squeeze' | 'cloth' | 'sip' | 'look' | 'heart' | 'shake' | 'stretch' | 'feet' | 'stream'
/** One timed beat of an exercise, shown as the cue under the picture. */
export type Beat = { s: number; cue: string; count?: boolean }
export type Env = { fig: Figure; sky: Sky; t: number; dt: number; bag: Record<string, Drift> }
type Scene = {
  beats: Beat[]; standing?: boolean
  pose: (b: number, k: number, t: number, T: number) => Partial<Pose>
  mid?: (c: Ctx, e: Env, b: number, k: number) => void
  held?: (c: Ctx, e: Env, b: number, k: number) => void
  front?: (c: Ctx, e: Env, b: number, k: number) => void
}

/** Which beat we are in, how far through it (0..1), and the time left. */
export function beatAt(beats: Beat[], t: number) {
  const total = beats.reduce((a, b) => a + b.s, 0); let r = t % total
  for (let i = 0; i < beats.length; i++) { if (r < beats[i].s) return { i, k: r / beats[i].s, left: Math.max(1, Math.ceil(beats[i].s - r)), total }; r -= beats[i].s }
  return { i: 0, k: 0, left: 1, total }
}

// in: quick to start, easing at the top. out: lets go early, then trails off.
const inh = (k: number) => ease(Math.pow(k, 0.82)), exh = (k: number) => 1 - ease(Math.pow(k, 0.72))
const idle = (t: number) => { const p = (t % 5.2) / 5.2; return 0.15 + 0.4 * (p < 0.4 ? inh(p / 0.4) : exh((p - 0.4) / 0.6)) }
const bag = (e: Env, k: string) => (e.bag[k] ??= new Drift())
const lap = REST.hands

function air(c: Ctx, e: Env, inn: number, out: number) {
  const a = bag(e, 'in'), b = bag(e, 'out'), n = e.fig.nose, m = e.fig.mouth, warm = e.sky.night ? '#FFE3B0' : '#FFFFFF'
  a.emit(inn * 22, e.dt, () => { const an = 0.5 + Math.random() * 1.6, r = 70 + Math.random() * 34; return { x: n[0] + Math.cos(an) * r, y: n[1] + Math.sin(an) * r * 0.7 + 8, life: 1.15, r: 5 } })
  a.step(e.t, e.dt, (d, w) => { const dx = n[0] - d.x, dy = n[1] + 3 - d.y, l = Math.hypot(dx, dy) || 1; const v = 40 + d.age * 90; d.vx = dx / l * v + w[0] * 22; d.vy = dy / l * v + w[1] * 22; if (l < 7) d.age = d.life })
  b.emit(out * 20, e.dt, () => ({ x: m[0] + (Math.random() - 0.5) * 5, y: m[1] + 2, vx: (Math.random() - 0.5) * 34, vy: 62 + Math.random() * 30, life: 2.2, r: 5 }))
  b.step(e.t, e.dt, (d, w) => { d.vx += w[0] * 60 * e.dt; d.vx *= 1 - e.dt * 0.5; d.vy *= 1 - e.dt * 0.9 })
  a.paint(c, warm, 0.5, 0); b.paint(c, warm, 0.15, 3)
}

function rings(c: Ctx, x: number, y: number, age: number, r: number, col: string, flat = 1) {
  if (age < 0 || age > 1) return
  c.strokeStyle = alpha(col, 0.75 * (1 - age) ** 1.5); c.lineWidth = 3.4 * (1 - age) + 0.6; const q = 10 + r * (1 - (1 - age) ** 2.4); ellipse(c, x, y, q, q * flat); c.stroke()
}

export const SCENES: Record<Exclude<SceneId, 'stream'>, Scene> = {
  breathe: {
    beats: [{ s: 4, cue: 'Breathe in through your nose', count: true }, { s: 6, cue: 'Let it out slowly through your mouth', count: true }],
    pose: (b, k) => ({ breath: b ? exh(k) : inh(k), lift: b ? 0 : inh(k) * 0.12, pitch: b ? lerp(-0.05, 0.09, ease(k * 1.4)) : lerp(0.09, -0.05, ease(k)), open: b ? 0.55 * ramp(k, 0, 0.1) * (1 - ramp(k, 0.86, 1)) : 0, lids: b ? lerp(0.35, 0.92, ramp(k, 0, 0.4)) : lerp(0.92, 0.3, ramp(k, 0.1, 0.7)), brow: b ? 0 : 0.25, smile: 0.4,
      hands: [lap[0], { x: 46, y: 132 - (b ? exh(k) : inh(k)) * 3, rot: 0.1, curl: 0.1, spread: 0.5, ex: 102, ey: 112, thumb: 1 }], top: 1 }),
    front: (c, e, b, k) => air(c, e, b ? 0 : ramp(k, 0, 0.1) * (1 - ramp(k, 0.8, 1)), b ? ramp(k, 0, 0.08) * (1 - ramp(k, 0.75, 1)) : 0),
  },
  hug: {
    beats: [{ s: 1.15, cue: 'Tap one side' }, { s: 1.15, cue: 'Then the other' }],
    pose: (b, k, t) => {
      const up = (on: boolean) => on ? Math.sin(clamp(k / 0.46) * Math.PI) ** 1.2 : 0, A = up(b === 0), B = up(b === 1), br = idle(t)
      return { breath: br, lids: 0.82, smile: 0.4, crossed: true, pitch: 0.1, lean: (b ? 1 : -1) * 1.8, roll: (b ? 1 : -1) * 0.025, top: 1,
        // each hand rests on the opposite upper arm and lifts from the wrist
        hands: [{ x: 34 - A * 2, y: 66 - br * 4 - A * 5, rot: 0.12 - A * 0.42, curl: 0.12, spread: 0.55, ex: -48, ey: 118, thumb: -1 }, { x: -34 + B * 2, y: 72 - br * 4 - B * 5, rot: -0.12 + B * 0.42, curl: 0.12, spread: 0.55, ex: 48, ey: 124, thumb: 1 }] }
    },
    front: (c, e, b, k) => { const p = e.fig.palm[b], gold = e.sky.night ? '#FFD98C' : '#FFF6DC', a = (k - 0.46) / 0.54; rings(c, p[0] + (b ? -14 : 14), p[1] - 8, a, 34, gold); rings(c, p[0] + (b ? -14 : 14), p[1] - 8, a - 0.16, 46, gold) },
  },
  hum: {
    beats: [{ s: 4, cue: 'Breathe in', count: true }, { s: 7, cue: 'Hum one long, low note: mmmm', count: true }],
    pose: (b, k, t) => { const v = b ? ramp(k, 0, 0.08) * (1 - ramp(k, 0.9, 1)) : 0; return { breath: b ? exh(k) : inh(k), lids: b ? 0.95 : 0.35, smile: b ? 0.4 : 0.35, brow: b ? 0.3 : 0.1, pitch: b ? 0.07 : -0.04, lean: b ? Math.sin(t * 1.1) * 3.5 : 0, roll: b ? Math.sin(t * 1.1 - 0.5) * 0.035 : 0, tremor: v * 0.16, hands: [lap[0], { x: 42, y: 92 - (b ? exh(k) : inh(k)) * 6, rot: 0.05, curl: 0.1, spread: 0.5, ex: 104, ey: 116, thumb: 1 }], top: 1 } },
    front: (c, e, b, k) => { if (!b) return air(c, e, 1 - ramp(k, 0.8, 1), 0); const v = ramp(k, 0, 0.08) * (1 - ramp(k, 0.9, 1)), p = e.fig.chest, g = e.sky.night ? '#FFD98C' : '#FFF6DC'; glow(c, p[0], p[1] + 8, 78, g, v * 0.42); for (let i = 0; i < 5; i++) { const a = (e.t * 0.5 + i / 5) % 1, r = 30 + a * 128; c.strokeStyle = alpha(g, v * 0.72 * (1 - a) ** 1.3); c.lineWidth = 2.6; c.beginPath(); for (let q = 0; q <= 60; q++) { const an = q / 60 * TAU, w = r + Math.sin(an * 14 + e.t * 22) * 1.9 * (1 - a); c[q ? 'lineTo' : 'moveTo'](p[0] + Math.cos(an) * w, p[1] + 8 + Math.sin(an) * w * 0.9) } c.stroke() } air(c, e, 0, 0) },
  },
  squeeze: {
    beats: [{ s: 5, cue: 'Squeeze fists, arms and shoulders', count: true }, { s: 8, cue: 'Let it all drop. Feel the difference', count: true }],
    pose: (b, k) => {
      if (b === 0) { const g = ramp(k, 0, 0.22); return { breath: 0.4 + g * 0.5, lift: g, tremor: ramp(k, 0.2, 0.5), lids: 0.25 + g * 0.5, brow: -g, smile: 0.05, pitch: 0.04 * g, hands: [{ x: lerp(-98, -56, g), y: lerp(200, 80, g), rot: 0.2, curl: lerp(0.3, 1, g), ex: -102, ey: 118, thumb: 1 }, { x: lerp(98, 56, g), y: lerp(200, 80, g), rot: -0.2, curl: lerp(0.3, 1, g), ex: 102, ey: 118, thumb: -1 }] } }
      const g = exh(k * 1.3); return { breath: g * 0.8, lift: -0.18 * (1 - ramp(k, 0.4, 1)), lids: 0.92 - ramp(k, 0.75, 1) * 0.6, brow: 0.15, smile: 0.1 + ramp(k, 0.2, 0.7) * 0.5, open: 0.4 * (1 - ramp(k, 0.2, 0.5)), pitch: 0.16 * (1 - ramp(k, 0.5, 1)), hands: [{ ...lap[0], curl: 0.16, spread: 0.8 }, { ...lap[1], curl: 0.16, spread: 0.8 }] }
    },
    front: (c, e, b, k) => { if (b) { const g = e.sky.night ? '#FFD98C' : '#FFF6DC'; for (let i = 0; i < 3; i++) rings(c, 0, 90, k * 2.2 - i * 0.2, 170, g, 0.9); return air(c, e, 0, ramp(k, 0, 0.05) * (1 - ramp(k, 0.3, 0.5))) } air(c, e, 0, 0); const s = ramp(k, 0.15, 0.4); for (const p of e.fig.palm) for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.5, r = 25 + noise(e.t * 9, i) * 3; c.strokeStyle = alpha(e.sky.a1, s * 0.75); c.lineWidth = 3; c.beginPath(); c.moveTo(p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r); c.lineTo(p[0] + Math.cos(a) * (r + 10), p[1] + Math.sin(a) * (r + 10)); c.stroke() } },
  },
  cloth: {
    beats: [{ s: 10, cue: 'Hold something cool to your cheeks' }, { s: 6, cue: 'Notice the cool. Let your breath slow' }],
    pose: (b, k, t) => { const br = idle(t * 0.85), press = Math.sin(t * 0.9) * 1.4; return { breath: br, lids: 0.96, pitch: 0.17, smile: b ? 0.4 : 0.25, brow: b ? 0.15 : 0.35 * (1 - ramp(k, 0, 0.3)), roll: Math.sin(t * 0.5) * 0.025, hands: [{ x: -59 + press, y: 4 - br * 3, rot: -0.08, curl: 0.16, spread: 0.3, ex: -98, ey: 86, thumb: 1 }, { x: 59 - press, y: 4 - br * 3, rot: 0.08, curl: 0.16, spread: 0.3, ex: 98, ey: 86, thumb: -1 }] } },
    mid: (c, e) => {
      for (const i of [0, 1]) { const s = i ? 1 : -1, p = e.fig.palm[i], x = p[0] - s * 7, y = p[1] + 1; const h = shape([[x - 19, y - 27], [x + 1, y - 33], [x + 20, y - 25], [x + 23, y + 4], [x + 17 + Math.sin(e.t * 1.3 + i) * 1.5, y + 31], [x - 2, y + 36], [x - 20 + Math.sin(e.t * 1.1 + i) * 1.5, y + 29], [x - 23, y]]); solid(c, h, '#CFE3E2', '#86A9B4', '#FFFFFF', 8, 5); c.save(); c.clip(h); c.strokeStyle = alpha('#6E95A3', 0.6); c.lineWidth = 1.7; c.stroke(line([[x - 22, y + 18], [x, y + 25], [x + 22, y + 17]])); c.stroke(line([[x - 10, y - 30], [x - 13, y], [x - 8, y + 34]])); c.restore() }
    },
    front: (c, e) => {
      const d = bag(e, 'drip'); d.emit(1.5, e.dt, () => { const p = e.fig.palm[Math.random() < 0.5 ? 0 : 1]; return { x: p[0] + (Math.random() - 0.5) * 24, y: p[1] + 32, vy: 8, life: 1.15, r: 2.4 } })
      d.step(e.t, e.dt, (q) => { q.vy += 420 * e.dt * clamp(q.age * 2.4) }); for (const q of d.d) { c.fillStyle = alpha('#E6F5F6', 0.92 * (1 - (q.age / q.life) ** 3)); const l = clamp(q.vy / 130, 0, 1.6); ellipse(c, q.x, q.y, 2.3, 2.6 + l * 2.6); c.fill() }
      const m = bag(e, 'mist'); m.emit(5, e.dt, () => { const p = e.fig.palm[Math.random() < 0.5 ? 0 : 1]; return { x: p[0] + (Math.random() - 0.5) * 34, y: p[1], vy: 7, life: 2.4, r: 11 } }); m.step(e.t, e.dt, (q, n) => { q.vx = n[0] * 14 }); m.paint(c, '#E9FAFB', 0.24, 1.6)
    },
  },
  sip: {
    beats: [{ s: 7, cue: 'Feel the warmth in your hands' }, { s: 2.6, cue: 'Take a small, slow sip' }, { s: 6, cue: 'Follow the warmth going down' }],
    pose: (b, k, t) => { const u = b === 1 ? ease(Math.min(1, k * 1.7)) : b === 2 ? 1 - ramp(k, 0.06, 0.34) : 0, br = idle(t); return { breath: br, pitch: lerp(0.17, 0.02, u), lids: b === 0 ? 0.42 : b === 1 ? 0.8 : lerp(0.95, 0.4, ramp(k, 0.6, 1)), gy: 0.5 * (1 - u), smile: b === 2 ? 0.35 + ramp(k, 0.2, 0.6) * 0.35 : 0.3, brow: u * 0.3, top: 1,
      hands: [{ x: -34, y: lerp(116, 9, u) - br * 2, rot: lerp(-0.2, 0.15, u), curl: 0.42, spread: 0.15, ex: -94, ey: lerp(130, 96, u), thumb: -1 }, { x: 34, y: lerp(116, 9, u) - br * 2, rot: lerp(0.2, -0.15, u), curl: 0.42, spread: 0.15, ex: 94, ey: lerp(130, 96, u), thumb: 1 }] } },
    mid: (c, e) => {
      const f = e.fig, x = (f.palm[0][0] + f.palm[1][0]) / 2, y = (f.palm[0][1] + f.palm[1][1]) / 2, up = clamp((96 - y) / 130)
      const body = shape([[x - 24, y - 26], [x, y - 23], [x + 24, y - 26], [x + 22, y + 2], [x + 15, y + 24], [x, y + 27], [x - 15, y + 24], [x - 22, y + 2]])
      c.fillStyle = alpha('#3A1420', 0.16); ellipse(c, x + 6, y + 12, 34, 30); c.fill()
      solid(c, body, '#C8734A', '#7C3A26', '#F0B27E', 10, 6); c.save(); c.clip(body); c.strokeStyle = alpha('#F8E8C6', 0.85); c.lineWidth = 2; c.stroke(line([[x - 24, y - 12], [x, y - 8], [x + 24, y - 12]])); c.restore()
      c.fillStyle = '#8F452C'; ellipse(c, x, y - 26, 24.5, 6.5 - up * 2); c.fill(); c.fillStyle = '#B9793F'; ellipse(c, x, y - 25, 21, 4.8 - up * 2); c.fill(); c.fillStyle = alpha('#FFE3B0', 0.5); ellipse(c, x - 7, y - 26, 7, 1.4); c.fill()
      const s = bag(e, 'steam'); s.emit(15, e.dt, () => ({ x: x + (Math.random() - 0.5) * 26, y: y - 29, vy: -20 - Math.random() * 10, life: 3.1, r: 8 })); s.step(e.t, e.dt, (d, n) => { d.vx += (n[0] * 30 - d.vx) * e.dt * 1.8; d.vy -= e.dt * 2 })
    },
    front: (c, e) => { bag(e, 'steam').paint(c, '#FFFFFF', e.sky.night ? 0.1 : 0.24, 2); const f = e.fig; glow(c, (f.palm[0][0] + f.palm[1][0]) / 2, (f.palm[0][1] + f.palm[1][1]) / 2, 92, '#FFC36B', 0.12) },
  },
  look: {
    beats: [{ s: 5, cue: 'Turn your head slowly to one side' }, { s: 2.5, cue: 'Let your eyes land on something' }, { s: 5, cue: 'Now slowly to the other side' }, { s: 2.5, cue: 'Let your eyes land on something' }],
    // the eyes get there first, then the head follows
    pose: (b, k, t) => { const a = [lerp(0.44, -0.44, ease(k * 1.12)), -0.44, lerp(-0.44, 0.44, ease(k * 1.12)), 0.44][b], lead = b === 0 ? -Math.sin(clamp(k * 1.5) * Math.PI) : b === 2 ? Math.sin(clamp(k * 1.5) * Math.PI) : 0; return { breath: idle(t), yaw: a, gx: lead * 0.6 + a * 0.2, gy: b % 2 ? 0.1 : 0, pitch: b % 2 ? 0.04 : -0.03, roll: a * 0.07, lean: a * 5, lids: 0.04, brow: b % 2 ? 0.45 * ramp(k, 0, 0.3) : 0.1, smile: b % 2 ? 0.55 : 0.3 } },
  },
  heart: {
    beats: [{ s: 6, cue: '“This is a hard moment.”' }, { s: 6, cue: '“Other people feel this too.”' }, { s: 6, cue: '“I can go gently with myself.”' }],
    pose: (_b, _k, t) => { const br = idle(t * 0.9), s = Math.sin(t * 0.62); return { breath: br, lids: 0.86 + s * 0.1, smile: 0.4, pitch: 0.12, lean: s * 4.5, roll: Math.sin(t * 0.62 - 0.6) * 0.05, brow: 0.1, top: 0, hands: [{ x: -38, y: 84 - br * 5, rot: -0.05, curl: 0.1, spread: 0.55, ex: -104, ey: 112, thumb: -1 }, { x: 46, y: 136 - br * 3, rot: 0.1, curl: 0.12, spread: 0.45, ex: 104, ey: 122, thumb: 1 }] } },
    front: (c, e) => { const p = e.fig.palm[0], h = (e.t * 0.95) % 1, beat = Math.exp(-((h - 0.1) ** 2) / 0.004) + 0.6 * Math.exp(-((h - 0.32) ** 2) / 0.006); glow(c, p[0], p[1], 74 + beat * 12, '#FFCB7A', 0.28 + beat * 0.14) },
  },
  shake: {
    standing: true,
    beats: [{ s: 12, cue: 'Shake it out: hands, arms, legs', count: true }, { s: 6, cue: 'Stop. Stand still and notice' }],
    pose: (b, k, t) => {
      const g = b ? 0 : ramp(k, 0, 0.12) * (1 - ramp(k, 0.94, 1)), w = t * TAU * 2.7, q = (p: number) => Math.sin(w + p) + 0.35 * Math.sin(w * 1.9 + p * 2)
      return { breath: b ? exh(k * 1.2) * 0.9 + idle(t) * 0.3 : 0.4 + 0.2 * Math.sin(t * 2.4), drop: g * (12 + 9 * Math.sin(w)), lift: g * (0.3 + 0.28 * Math.sin(w + 0.9)), lean: g * 8 * Math.sin(w * 0.5), roll: g * 0.09 * Math.sin(w * 0.5 - 0.9), yaw: g * 0.12 * Math.sin(w * 0.5), smile: b ? 0.45 : 0.6, open: b ? 0.25 * (1 - ramp(k, 0.2, 0.4)) : g * 0.3, lids: b ? 0.9 * ramp(k, 0.05, 0.3) : 0.15,
        hands: [{ x: lerp(-92, -118 + 24 * q(0), g), y: lerp(212, 150 + 30 * q(1), g), ex: lerp(-82, -100 + 5 * q(0.6), g), ey: 116 + g * 6 * q(0.4), rot: g * 0.95 * q(2.1), curl: lerp(0.3, 0.2, g), spread: 0.3 + g * 0.7, thumb: 1 }, { x: lerp(92, 118 + 24 * q(1.4), g), y: lerp(212, 150 + 30 * q(2.6), g), ex: lerp(82, 100 + 5 * q(2), g), ey: 116 + g * 6 * q(1.8), rot: g * 0.95 * q(3.7), curl: lerp(0.3, 0.2, g), spread: 0.3 + g * 0.7, thumb: -1 }] }
    },
    front: (c, e, b, k) => { if (b) { for (let i = 0; i < 3; i++) rings(c, 0, 590, k * 2 - i * 0.22, 150, e.sky.night ? '#FFD98C' : '#FFF6DC', 0.24); return } for (const i of [0, 1]) { const p = e.fig.palm[i], s = i ? 1 : -1; for (let j = 0; j < 3; j++) { c.strokeStyle = alpha(e.sky.a1, 0.28 + 0.22 * noise(e.t * 8, i * 3 + j)); c.lineWidth = 3; const r = 42 + j * 10; c.beginPath(); c.arc(p[0] - s * 14, p[1], r, s > 0 ? -0.45 : Math.PI - 0.45, s > 0 ? 0.45 : Math.PI + 0.45); c.stroke() } } },
  },
  stretch: {
    standing: true,
    beats: [{ s: 5, cue: 'Breathe in, arms float up' }, { s: 4, cue: 'Lean over one side' }, { s: 4, cue: 'And the other' }, { s: 6, cue: 'Breathe out, arms come down' }],
    pose: (b, k) => {
      const up = b === 0 ? ease(k) : b === 3 ? 1 - ease(k) : 1, ln = b === 1 ? Math.sin(ease(k) * Math.PI) : b === 2 ? -Math.sin(ease(k) * Math.PI) : 0
      const arc = (s: number) => { const a = lerp(0.2, 2.92, up), r = 190; return { x: s * 60 + s * Math.sin(a) * r + ln * 78, y: 22 + Math.cos(a) * r + Math.abs(ln) * 12 + (s * ln) * 26 * up, rot: s * lerp(0.3, -0.1, up), curl: lerp(0.3, 0.06, up), spread: lerp(0.3, 0.9, up), thumb: up > 0.5 ? -s : -s } }
      return { breath: b === 0 ? inh(k) : b === 3 ? exh(k) : 0.8 - 0.2 * Math.sin(k * Math.PI), lift: up * 0.55, lean: ln * 25, roll: ln * 0.2, pitch: -0.15 * up, lids: b === 3 ? 0.8 : 0.35 + Math.abs(ln) * 0.5, smile: 0.5, open: b === 3 ? 0.3 * (1 - ramp(k, 0.6, 0.9)) : 0, hands: [arc(-1), arc(1)] }
    },
  },
  feet: {
    standing: true,
    beats: [{ s: 5, cue: 'Press both feet into the floor', count: true }, { s: 5, cue: 'Soften. Let the floor hold you', count: true }, { s: 8, cue: 'Sway slowly, side to side' }],
    pose: (b, k, t) => { const pr = b === 0 ? Math.sin(clamp(k * 1.1) * Math.PI / 2) : b === 1 ? 1 - ease(k) : 0, s = b === 2 ? Math.sin(k * TAU * 2) * Math.sin(k * Math.PI) : 0; return { breath: idle(t), drop: b === 1 ? Math.sin(k * Math.PI) * 7 : -pr * 3, lean: s * 15, roll: -s * 0.05, lids: b === 2 ? 0.8 : 0.5, gy: 0.5, pitch: b === 2 ? 0.02 : 0.15, smile: 0.4, hands: [{ x: -88 + s * 14, y: 213, ex: -80 + s * 13, ey: 120, rot: 0, curl: lerp(0.3, 0.06, pr), spread: 0.3 + pr * 0.6, thumb: 1 }, { x: 88 + s * 14, y: 213, ex: 80 + s * 13, ey: 120, rot: 0, curl: lerp(0.3, 0.06, pr), spread: 0.3 + pr * 0.6, thumb: -1 }] } },
    front: (c, e, b, k) => { const g = e.sky.night ? '#FFD98C' : '#FFF6DC', a = b === 0 ? ramp(k, 0, 0.5) : b === 1 ? 1 - ramp(k, 0.3, 1) : 0.25; for (const s of [-1, 1]) { c.save(); c.translate(s * 42, 592); c.scale(1, 0.26); glow(c, 0, 0, 70, g, a * 0.8); c.restore(); for (let i = 0; i < 2; i++) rings(c, s * 42, 592, (e.t * 0.42 + i / 2) % 1, 60 * a + 8, g, 0.24) } },
  },
}
export type { P }
