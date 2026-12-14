import { alpha, clamp, lerp, Spring } from './core'
import { Figure, LOOKS, REST, type Pose } from './figure'
import { beatAt, SCENES, type Env, type SceneId } from './scenes'
import { Awning, backdrop, cushion, DAY, Drift, jar, motes, NIGHT, plant, Sparrow, step, Stream, type View } from './world'

export type Tick = { cue: string; count: number | null; beat: number; k: number }
export type StageOptions = { scene: SceneId; /** the open exercise; a new one always starts from its first beat */ run?: string | null; look: keyof typeof LOOKS; night: boolean; /** css pixels kept clear at the bottom for the cue */ foot?: number; /** a beat begins: which, and for how many seconds */ onBeat?: (scene: SceneId, i: number, s: number) => void; onHeart?: (second: boolean) => void; onTick?: (t: Tick) => void }

/** Runs one canvas: sizes it, keeps time, and paints the current scene. Stops by itself off screen. */
export class Stage {
  private fig = new Figure(); private awn = new Awning(); private bird = new Sparrow(); private stream = new Stream()
  private bag: Record<string, Drift> = {}; private raf = 0; private prev = 0; private t = 0; private life = 3; private visible = true; private key = ''; private cycle = -1; private pulse = 0
  private par = new Spring(0, 0.6, 1); private ro: ResizeObserver; private io: IntersectionObserver; private slow = 0; private dprCap = 2
  paused = false

  constructor(private cv: HTMLCanvasElement, private o: StageOptions) {
    this.fig.look = LOOKS[o.look]
    this.ro = new ResizeObserver(() => { this.size(); this.paint(0) }); this.ro.observe(cv)
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.run() }); this.io.observe(cv)
    document.addEventListener('visibilitychange', this.run); this.size()
    // settle the springs so the first frame is already a pose, not a lurch into one
    for (let i = 0; i < 90; i++) this.advance(1 / 45, false)
    this.paint(0); this.run()
  }
  set(o: Partial<StageOptions>) {
    const fresh = (o.scene && o.scene !== this.o.scene) || ('run' in o && o.run !== this.o.run)
    this.o = { ...this.o, ...o }; this.fig.look = LOOKS[this.o.look]
    if (fresh) { this.t = 0; this.bag = {}; this.key = ''; this.cycle = -1; const st = this.o.scene !== 'stream' && !!SCENES[this.o.scene].standing; if (st !== this.fig.standing) this.fig.reset(); for (let i = 0; i < 70; i++) this.advance(1 / 45, false); this.t = 0 }
    this.paint(0)
  }
  pause(p: boolean) { if (this.paused && !p) this.cycle = -1; this.paused = p; this.run() }
  addLeaf(text: string) { this.stream.add(text, this.life); if (this.paused) this.paint(0) }
  destroy() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); document.removeEventListener('visibilitychange', this.run) }

  private size() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(this.dprCap, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d))
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h }
  }
  private run = () => { cancelAnimationFrame(this.raf); if (this.paused || !this.visible || document.hidden) return; this.prev = 0; this.raf = requestAnimationFrame(this.frame) }
  private frame = (now: number) => {
    const raw = this.prev ? (now - this.prev) / 1000 : 1 / 60; this.prev = now
    // a phone that cannot keep up gets fewer pixels, not fewer frames
    this.slow = lerp(this.slow, raw > 0.024 ? 1 : 0, 0.03); if (this.slow > 0.75 && this.dprCap > 1) { this.dprCap -= 0.5; this.slow = 0; this.size() }
    const dt = Math.min(0.05, raw); this.advance(dt, true); this.paint(dt); this.raf = requestAnimationFrame(this.frame)
  }
  private advance(dt: number, tell: boolean) {
    this.t += dt; this.life += dt
    if (this.o.scene === 'stream') return
    const s = SCENES[this.o.scene], b = beatAt(s.beats, this.t)
    this.fig.standing = !!s.standing
    const pose: Pose = { ...REST, ...s.pose(b.i, b.k, this.t, b.total) }
    this.fig.step(pose, this.life, dt)
    this.par.step(-pose.yaw * 46 - pose.lean * 0.4, dt)
    if (tell) {
      const at = Math.floor(this.t / b.total) * s.beats.length + b.i; if (at !== this.cycle) { this.cycle = at; this.o.onBeat?.(this.o.scene, b.i, s.beats[b.i].s) }
      // same clock as the glow on the chest
      const h = (this.life * 0.95) % 1; if (this.o.scene === 'heart') { if (this.pulse < 0.07 && h >= 0.07) this.o.onHeart?.(false); if (this.pulse < 0.29 && h >= 0.29) this.o.onHeart?.(true) } this.pulse = h
      const key = `${b.i}|${b.left}`; if (key !== this.key) { this.key = key; this.o.onTick?.({ cue: s.beats[b.i].cue, count: s.beats[b.i].count ? b.left : null, beat: b.i, k: b.k }) } }
  }

  private paint(dt: number) {
    const c = this.cv.getContext('2d'); if (!c) return
    const W = this.cv.width, H = this.cv.height, sky = this.o.night ? NIGHT : DAY, t = this.life
    c.setTransform(1, 0, 0, 1, 0, 0)
    if (this.o.scene === 'stream') {
      const k = Math.max(H / 620, W / 900), v: View = { x0: -W / k / 2, x1: W / k / 2, y0: 0, y1: H / k }
      c.setTransform(k, 0, 0, k, W / 2, 0); this.stream.draw(c, v, sky, t, dt, () => this.awn.draw(c, v, sky, t, dt, 34)); return
    }
    const sc = SCENES[this.o.scene], st = !!sc.standing
    // frame the body: a seated portrait, or the whole figure with room for raised arms
    const top = st ? (this.o.scene === 'stretch' ? -322 : -232) : -232, bot = st ? 626 : 324, wide = st ? 420 : 390
    const foot = (this.o.foot ?? 0) * H / Math.max(1, this.cv.clientHeight), k = Math.min((H - foot) / (bot - top), W / wide), vh = H / k, y0 = bot + foot / k - vh + (vh - foot / k - (bot - top)) * 0.3
    const v: View = { x0: -W / k / 2, x1: W / k / 2, y0, y1: y0 + vh }, ground = st ? 470 : 186, unit = st ? 1.5 : 1
    c.setTransform(k, 0, 0, k, W / 2, -y0 * k); c.lineCap = 'round'; c.lineJoin = 'round'
    const par = this.par.x
    backdrop(c, v, sky, t, par, ground); step(c, v, sky, ground, st ? 590 : 290)
    const half = (v.x1 - v.x0) / 2, side = Math.min(half - 46 * unit, 330 * unit), base = ground + 26 * unit
    plant(c, sky, side + par * 0.9, base + 8, 1.02 * unit, t, 5)
    if (half > 300 * unit) { plant(c, sky, -side - 60 * unit + par * 0.9, base + 4, 0.86 * unit, t, 17) }
    jar(c, sky, -side - 4 + par * 0.9, base, 0.98 * unit, '#D9822F'); jar(c, sky, -side + 46 * unit + par * 0.9, base + 10 * unit, 0.78 * unit, '#9DAF5C')
    this.bird.draw(c, -side + par * 0.9, base - 69 * unit, 1.05 * unit, t, dt, sky.night)
    const e: Env = { fig: this.fig, sky, t, dt, bag: this.bag }, b = beatAt(sc.beats, this.t)
    if (st) { c.fillStyle = alpha('#3A1420', 0.26); c.beginPath(); c.ellipse(10, 592, 92, 13, 0, 0, Math.PI * 2); c.fill() } else { c.save(); c.translate(0, -28); cushion(c, sky, clamp(1 - this.fig.chest[1] / 90) * 2); c.restore() }
    this.fig.draw(c, sc.mid && (() => sc.mid!(c, e, b.i, b.k)), sc.held && (() => sc.held!(c, e, b.i, b.k)))
    if (sky.night) { c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = 'rgba(58,24,84,.42)'; c.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); c.restore() }
    sc.front?.(c, e, b.i, b.k)
    motes(c, v, sky, t); this.awn.draw(c, v, sky, t, dt, (st ? 44 : 30) * 1)
  }
}
