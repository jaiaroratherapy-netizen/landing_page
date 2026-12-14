import type { SceneId } from './scenes'

// Every sound is made here, live, so it can follow the movement exactly and there is nothing to download.
// Kept dark on purpose: almost nothing above 2 kHz, where hiss turns sharp and tiring.

type Voice = 'vanshika' | 'jai'
const r = (a: number, b: number) => a + Math.random() * (b - a)

export class Sound {
  private ac: AudioContext | null = null
  private master!: GainNode; private room!: ConvolverNode; private noise!: AudioBuffer
  /** one-shots for the current exercise; swapped out whole when the exercise changes, so nothing rings on */
  private bus!: GainNode; private air!: GainNode; private wind!: GainNode; private music!: GainNode; private step = 3; private noteTimer = 0
  private timer = 0; private on = false; private home = true; private settle = 0; private tapped = false; private scene: SceneId = 'breathe'; private night = false; private voice: Voice = 'vanshika'

  /** Must be called from a tap or key press: browsers keep pages silent until then. */
  start(tap = true) {
    if (tap) this.tapped = true
    if (!this.ac) {
      const ac = this.ac = new AudioContext(), sr = ac.sampleRate
      const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; 
      const shelf = ac.createBiquadFilter(), roof = ac.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 2200; shelf.gain.value = -9; roof.type = 'lowpass'; roof.frequency.value = 5200; roof.Q.value = 0.3
      const floor = ac.createBiquadFilter(); floor.type = 'highpass'; floor.frequency.value = 170; floor.Q.value = 0.5 // no rumble
      lim.connect(floor).connect(shelf).connect(roof).connect(ac.destination)
      this.master = ac.createGain(); this.master.gain.value = 0; this.master.connect(lim)
      this.noise = ac.createBuffer(1, sr * 5, sr); const d = this.noise.getChannelData(0); let p0 = 0, p1 = 0, p2 = 0
      // pink, like wind, water and breath. White noise is what hisses.
      for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p0 = 0.99765 * p0 + w * 0.099046; p1 = 0.963 * p1 + w * 0.2965164; p2 = 0.57 * p2 + w * 1.0526913; d[i] = (p0 + p1 + p2 + w * 0.1848) * 0.22 }
      const x = sr >> 2; for (let i = 0; i < x; i++) { const k = i / x, j = d.length - x + i; d[j] = d[j] * Math.sqrt(1 - k) + d[i] * Math.sqrt(k) }
      const ir = ac.createBuffer(2, sr * 1.8, sr); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2 }
      this.room = ac.createConvolver(); this.room.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.3; this.room.connect(wet).connect(this.master)
      this.bus = this.newBus(); this.air = this.newAir(); this.bed(); this.startMusic()
      document.addEventListener('visibilitychange', this.seen)
      this.tick()
    }
    if (!this.on) this.settle = this.ac.currentTime + 3.5 // the garden first, the exercise after
    this.on = true; this.ac.resume().catch(() => {})
    this.master.gain.cancelScheduledValues(0); this.master.gain.setTargetAtTime(2.1, this.ac.currentTime, 0.5)
  }
  /** Some browsers allow sound straight away; if this one does, the garden is already there. */
  async greet() { this.start(false); const ac = this.ac; await new Promise((ok) => setTimeout(ok, 400)); if (!this.ac) return false; if (ac?.state === 'running') return true; if (!this.tapped) this.on = false; return false }
  mute() { this.on = false; if (this.ac) { this.master.gain.cancelScheduledValues(0); this.master.gain.setTargetAtTime(0, this.ac.currentTime, 0.08) } }
  destroy() { clearTimeout(this.timer); clearTimeout(this.noteTimer); document.removeEventListener('visibilitychange', this.seen); void this.ac?.close(); this.ac = null }

  /** `home`: no exercise is open, so only the garden is heard. */
  set(scene: SceneId, night: boolean, voice: Voice, home: boolean) {
    const move = scene !== this.scene || home !== this.home, sky = night !== this.night; this.scene = scene; this.home = home; this.night = night; this.voice = voice
    if (!this.ac) return
    if (move) { this.hush(0.7); this.bed(); this.wind.gain.setTargetAtTime(this.windLevel(), this.ac.currentTime, 1.4); this.music.gain.setTargetAtTime(this.musicLevel(), this.ac.currentTime, 1.6) }
    if (sky) { this.fade(this.air, 0.5); this.air = this.newAir() }
  }
  /** Stops whatever the exercise is sounding, e.g. on pause. */
  hush(s = 0.15) { if (this.ac) { this.fade(this.bus, s); this.bus = this.newBus() } }

  /** Only a hint of breeze: on its own it is easily mistaken for water, or for breathing. */
  private windLevel() { return this.home ? 0.16 : 0.1 }
  /** Music belongs to the first screen and floats over the stream. Other exercises keep their own quiet. */
  private musicLevel() { return this.home ? 1 : this.scene === 'stream' ? 0.75 : 0 }

  /** A soft held chord with single notes falling over it, unhurried and never the same twice. Five-note scale, so nothing clashes. */
  private startMusic() {
    const ac = this.ac!, lp = ac.createBiquadFilter(), send = ac.createGain(), pad = ac.createGain()
    this.music = ac.createGain(); this.music.gain.value = this.musicLevel(); this.music.connect(this.master); send.gain.value = 1.1; this.music.connect(send).connect(this.room)
    lp.type = 'lowpass'; lp.frequency.value = 900; pad.gain.setValueAtTime(0, ac.currentTime); pad.gain.linearRampToValueAtTime(1, ac.currentTime + 4); lp.connect(pad).connect(this.music)
    for (const [f, v] of [[130.81, 0.02], [196, 0.016], [261.63, 0.011], [329.63, 0.006]]) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.value = v; o.connect(g).connect(lp); o.start() }
    this.noteTimer = window.setTimeout(this.note, 900)
  }
  private note = () => {
    if (!this.ac) return
    if (this.on && this.ac.state === 'running' && this.musicLevel()) {
      const S = [196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25]
      const ring = (f: number, v: number, at = 0) => { const p = r(-0.35, 0.35); for (const [k, a, d] of [[1, 1, 3.4], [2, 0.22, 1.8], [3, 0.05, 0.9]]) this.tone(this.music, 'sine', f * k, f * k, 0.01, v * a, 0.03, d, at, p) }
      this.step = Math.min(S.length - 1, Math.max(0, this.step + [-2, -1, -1, 1, 1, 2][Math.floor(r(0, 6))]))
      ring(S[this.step], r(0.04, 0.062))
      if (Math.random() < 0.35) ring(S[Math.max(0, this.step - 2)], 0.034, r(0.35, 0.6))
    }
    this.noteTimer = window.setTimeout(this.note, r(1500, 3300))
  }

  private seen = () => { if (document.hidden) this.ac?.suspend().catch(() => {}); else if (this.on) this.ac?.resume().catch(() => {}) }
  private fade(g: GainNode, s: number) { const t = this.ac!.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, s); setTimeout(() => g.disconnect(), s * 6000) }
  private newBus() { const g = this.ac!.createGain(), send = this.ac!.createGain(); send.gain.value = 0.5; g.connect(this.master); g.connect(send).connect(this.room); return g }

  // ---------- building blocks ----------

  private hiss(out: AudioNode, type: BiquadFilterType, freq: number, q: number, at = 0, dur?: number) {
    const ac = this.ac!, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at
    s.buffer = this.noise; s.loop = true; s.loopStart = 0.25; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0
    s.connect(f).connect(g).connect(out); s.start(t, r(0.3, 4)); if (dur) s.stop(t + dur)
    return { f: f.frequency, g: g.gain, t }
  }
  private tone(out: AudioNode, type: OscillatorType, from: number, to: number, glide: number, peak: number, attack: number, decay: number, at = 0, pan = 0) {
    const ac = this.ac!, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(), t = ac.currentTime + at
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + glide); p.pan.value = pan
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + attack + decay + 0.05)
  }

  // ---------- sounds ----------

  /** A gain or pitch curve with rounded corners, so nothing starts or stops with an edge. */
  private bend(p: AudioParam, t: number, dur: number, f: (k: number) => number) { const c = new Float32Array(64); for (let i = 0; i < 64; i++) c[i] = f(i / 63); p.setValueCurveAtTime(c, t, dur) }

  /**
   * In and out are different sounds. In: light and airy, opening upward as the chest fills.
   * Out: a low, warm sigh that sinks and trails away, about an octave darker.
   */
  private breathe(inn: boolean, dur: number, loud = 1) {
    const hump = (k: number, top: number) => k < top ? Math.sin(k / top * Math.PI / 2) ** 2 : Math.cos((k - top) / (1 - top) * Math.PI / 2) ** 2
    if (inn) {
      const n = this.hiss(this.bus, 'bandpass', 620, 0.5, 0, dur + 0.1)
      this.bend(n.f, n.t, dur, (k) => 620 + 560 * Math.sin(k * Math.PI / 2)); this.bend(n.g, n.t, dur, (k) => 0.1 * loud * hump(k, 0.62))
    } else {
      const n = this.hiss(this.bus, 'lowpass', 720, 0.2, 0, dur + 0.1), h = this.hiss(this.bus, 'bandpass', 460, 1.5, 0, dur + 0.1)
      this.bend(n.f, n.t, dur, (k) => 720 - 360 * k); this.bend(n.g, n.t, dur, (k) => 0.058 * loud * hump(k, 0.24))
      this.bend(h.f, h.t, dur, (k) => 460 - 150 * k); this.bend(h.g, h.t, dur, (k) => 0.088 * loud * hump(k, 0.2))
    }
  }
  private hum(dur: number) {
    const ac = this.ac!, t = ac.currentTime, f = this.voice === 'jai' ? 123.5 : 196, g = ac.createGain(), lp = ac.createBiquadFilter(), vib = ac.createOscillator(), depth = ac.createGain()
    lp.type = 'lowpass'; lp.frequency.value = f * 3.4; lp.Q.value = 1.2; vib.frequency.value = 4.6; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f * 0.007, t + 2)
    vib.connect(depth); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.9); g.gain.linearRampToValueAtTime(0.085, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur * 0.96)
    for (const [k, v] of [[1, 0.6], [1.003, 0.4], [2, 0.12]]) { const o = ac.createOscillator(), a = ac.createGain(); o.type = k === 2 ? 'sine' : 'sawtooth'; a.gain.value = v; o.frequency.setValueAtTime(f * k * 0.985, t); o.frequency.linearRampToValueAtTime(f * k, t + 0.5); depth.connect(o.frequency); o.connect(a).connect(lp); o.start(t); o.stop(t + dur) }
    lp.connect(g).connect(this.bus); vib.start(t); vib.stop(t + dur)
  }
  private pat(at: number, pan: number, v = 0.4) { this.tone(this.bus, 'sine', 260, 130, 0.09, v, 0.005, 0.15, at, pan); const n = this.hiss(this.bus, 'bandpass', 520, 0.7, at, 0.1); n.g.setValueAtTime(v * 0.55, n.t); n.g.exponentialRampToValueAtTime(0.0001, n.t + 0.07) }
  private chime(f: number, v = 0.1, at = 0) { for (const [k, a, d] of [[1, 1, 2.6], [2.01, 0.32, 1.5], [3.02, 0.12, 0.8]]) this.tone(this.bus, 'sine', f * k, f * k, 0.01, v * a, 0.012, d, at) }
  private drop(v = 0.1, f = r(700, 1100), at = 0) { this.tone(this.bus, 'sine', f, f * 1.6, 0.09, v, 0.014, 0.16, at, r(-0.4, 0.4)) }

  /** The sound that runs underneath one exercise. */
  private bed() {
    const ac = this.ac!
    if (this.scene === 'stream' && !this.home) {
      // a slow brook heard from the bank: deep body, soft surface, both swelling like the current
      for (const [type, f, q, v, rate, sweep] of [['lowpass', 560, 0.2, 0.013, 0.09, 110], ['bandpass', 880, 0.5, 0.009, 0.16, 190]] as const) {
        const n = this.hiss(this.bus, type, f, q), l = ac.createOscillator(), d = ac.createGain(), w = ac.createGain(); l.frequency.value = rate; d.gain.value = sweep; w.gain.value = v * 0.22; l.connect(d).connect(n.f); l.connect(w).connect(n.g); l.start()
        n.g.setValueAtTime(0, n.t); n.g.linearRampToValueAtTime(v, n.t + 3)
      }
    }
  }
  private newAir() {
    const ac = this.ac!, g = ac.createGain(); g.gain.value = 1; g.connect(this.master); const far = ac.createGain(); far.gain.value = 0.7; g.connect(far).connect(this.room)
    // wind in leaves. Nearly level on purpose: a slow swell is heard as somebody breathing.
    this.wind = ac.createGain(); this.wind.gain.value = this.windLevel(); this.wind.connect(g)
    for (const [f, v, rate] of [[430, 0.028, 0.31], [860, 0.022, 0.47]]) { const n = this.hiss(this.wind, f < 500 ? 'lowpass' : 'bandpass', this.night ? f * 0.8 : f, 0.3), l = ac.createOscillator(), d = ac.createGain(), w = ac.createGain(); l.frequency.value = rate; d.gain.value = f * 0.06; w.gain.value = v * 0.07; l.connect(d).connect(n.f); l.connect(w).connect(n.g); l.start(); n.g.setValueAtTime(0, n.t); n.g.linearRampToValueAtTime(v, n.t + 2.5) }
    return g
  }
  /** Sparrows by day, crickets by night, water wherever there is some. Never on a fixed beat. */
  private tick = () => {
    if (!this.ac) return
    if (this.on && this.ac.state === 'running') {
      if (this.night) { const f = r(2300, 2500), p = r(-0.7, 0.7), n = 3 + Math.floor(r(0, 2)); for (let i = 0; i < n; i++) this.tone(this.air, 'sine', f, f * 1.005, 0.04, 0.012, 0.018, 0.045, i * 0.085, p) }
      else if (Math.random() < 0.3) this.bird()
      if (this.scene === 'stream' && !this.home) for (let i = 0; i < 2; i++) if (Math.random() < 0.6) this.drop(r(0.008, 0.02), r(300, 560), r(0, 1))
      if (this.scene === 'cloth' && Math.random() < 0.75) this.drop(0.09, undefined, r(0, 0.6))
    }
    this.timer = window.setTimeout(this.tick, r(800, 1500))
  }

  /** Whistled phrases, rounded like a koel or a dove, from somewhere across the garden. */
  private bird() {
    const p = r(-0.8, 0.8), far = r(0.35, 1)
    if (Math.random() < 0.45) { const f = r(560, 660); for (let i = 0; i < 3; i++) this.tone(this.air, 'sine', f * (i === 1 ? 1.12 : 1), f * 0.94, 0.3, 0.035 * far, 0.09, 0.26, i * 0.46, p) }
    else { const f = r(1250, 1650), n = 2 + Math.floor(r(0, 3)); for (let i = 0; i < n; i++) { const k = f * [1, 1.19, 1.06, 1.33][i]; this.tone(this.air, 'sine', k, k * r(1.04, 1.12), 0.12, 0.028 * far, 0.035, 0.14, i * r(0.2, 0.26), p) } }
  }

  // ---------- cues from the animation ----------

  /** A new beat of the exercise has just begun. */
  beat(scene: SceneId, i: number, dur: number) {
    if (!this.ac || !this.on || this.home) return
    if (this.settle) { if (this.ac.currentTime < this.settle || (i && (scene === 'breathe' || scene === 'hum'))) return; this.settle = 0 }
    // breath is only heard where the cue on screen says to breathe
    if (scene === 'breathe') this.breathe(i === 0, dur)
    else if (scene === 'hug') this.pat(0.5, i ? -0.45 : 0.45)
    else if (scene === 'hum') { if (i) this.hum(dur); else this.breathe(true, dur) }
    else if (scene === 'squeeze') { if (i) this.chime(392, 0.08, 0.1) }
    else if (scene === 'sip') { if (i === 1) { const n = this.hiss(this.bus, 'bandpass', 620, 1.4, 0.95, 0.75); n.f.linearRampToValueAtTime(980, n.t + 0.6); n.g.setValueAtTime(0, n.t); n.g.linearRampToValueAtTime(0.2, n.t + 0.3); n.g.linearRampToValueAtTime(0, n.t + 0.65) } }
    else if (scene === 'look') { if (i % 2) this.chime(i === 1 ? 440 : 523.25, 0.12, 0.1) }
    else if (scene === 'heart') this.chime([392, 440, 523.25][i], 0.07)
    else if (scene === 'shake') { if (i) this.chime(392, 0.07, 0.15); else for (let j = 1; j < dur * 5.4 - 3; j++) { const n = this.hiss(this.bus, 'bandpass', r(520, 820), 0.6, j / 5.4, 0.18), p = 0.26 * Math.min(1, j / 8); n.g.setValueAtTime(0, n.t); n.g.linearRampToValueAtTime(p, n.t + 0.07); n.g.linearRampToValueAtTime(0, n.t + 0.17) } }
    else if (scene === 'stretch') { if (i === 0 || i === 3) this.breathe(i === 0, dur); else this.chime(i === 1 ? 440 : 523.25, 0.06) }
    else if (scene === 'feet') { if (i === 0) this.pat(0.15, 0, 0.45); else if (i === 1) this.chime(392, 0.05) }
  }
  heartbeat(second: boolean) { if (!this.ac || !this.on || this.home || this.ac.currentTime < this.settle) return; const v = second ? 0.26 : 0.4; this.tone(this.bus, 'triangle', second ? 150 : 125, 62, 0.1, v, 0.008, 0.17) }
  plop() { if (this.ac && this.on) { this.drop(0.2, 420, 1.1); this.drop(0.09, 640, 1.2) } }
  found(n: number) { if (this.ac && this.on) this.chime([523.25, 587.33, 659.25, 783.99, 880][n % 5], 0.1) }
}
