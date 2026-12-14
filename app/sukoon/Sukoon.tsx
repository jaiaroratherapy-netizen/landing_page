'use client'
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Stage, type Tick } from './art/stage'
import { SCENES } from './art/scenes'
import { Sound } from './art/sound'
import { FEELINGS, SENSES, SKILLS, type FeelingId, type Skill } from './content'
import { Mood } from './Mood'
import css from './sukoon.module.css'

// The address holds the place (#angry/2), so the phone's back button works and nothing is saved anywhere.
const onHash = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }
const media = (q: string) => [(f: () => void) => { const m = window.matchMedia(q); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, () => window.matchMedia(q).matches] as const
const [subStill, isStill] = media('(prefers-reduced-motion: reduce)')
// Day or night comes from the visitor's own clock: day from 6:00 to 18:30. Checked again every half minute and on returning to the tab.
const DAWN = 6 * 60, DUSK = 18 * 60 + 30
const isNight = () => { const d = new Date(), m = d.getHours() * 60 + d.getMinutes(); return m < DAWN || m >= DUSK }
const onClock = (f: () => void) => { const id = setInterval(f, 30_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(id); document.removeEventListener('visibilitychange', f) } }
const go = (to: string) => { window.location.hash = to }

export function Sukoon() {
  const hash = useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => '')
  const late = useSyncExternalStore(onClock, isNight, () => false), reduced = useSyncExternalStore(subStill, isStill, () => false)
  const [nightPick, setNight] = useState<boolean | null>(null), [playPick, setPlay] = useState<boolean | null>(null)
  const [look, setLook] = useState<'vanshika' | 'jai'>('vanshika'), [tick, setTick] = useState<Tick | null>(null)
  const [sound, setSound] = useState(true), [awake, setAwake] = useState(false), audible = sound && awake
  const night = nightPick ?? late, paused = !(playPick ?? !reduced)

  const [fid, pos, from] = hash.split('/'), feeling = fid in FEELINGS ? FEELINGS[fid as FeelingId] : null
  const done = !!feeling && pos === 'done', n = feeling ? Math.max(0, Math.min(feeling.skills.length - 1, (Number(pos) || 1) - 1)) : 0
  const id = feeling && !done ? feeling.skills[n] : null, skill: Skill | null = id ? SKILLS[id] : null
  const scene = skill?.scene ?? (done ? 'heart' : 'breathe')

  const cv = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), snd = useRef<Sound | null>(null), help = useRef<HTMLDialogElement>(null), panel = useRef<HTMLElement>(null), first = useRef(true)
  useEffect(() => {
    const a = new Sound(); snd.current = a
    const s = new Stage(cv.current!, { scene: 'breathe', look: 'vanshika', night: false, onTick: setTick, onBeat: (...b) => a.beat(...b), onHeart: (x) => a.heartbeat(x) }); stage.current = s
    void a.greet().then((ok) => { if (ok && snd.current === a) setAwake(true) })
    return () => { s.destroy(); a.destroy(); stage.current = null; snd.current = null }
  }, [])
  useEffect(() => { snd.current?.set(scene, night, look, !skill); stage.current?.set({ scene, run: id, look, night, foot: !skill ? 30 : id === 'senses' ? 34 : 92 }) }, [scene, look, night, skill, id])
  useEffect(() => { stage.current?.pause(paused); if (paused) snd.current?.hush() }, [paused, scene])
  useEffect(() => {
    if (first.current) { first.current = false; return }
    window.scrollTo({ top: 0 }); panel.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }, [hash])

  // the first tap anywhere wakes the sound; its own button can always turn it off
  const wake = () => { snd.current?.start(); setAwake(true) }
  const beats = scene === 'stream' ? null : SCENES[scene].beats
  const showCue = skill && id !== 'senses' && beats, cue = tick && beats?.some((b) => b.cue === tick.cue) ? tick : null
  const slowBeat = !!beats && beats.every((b) => b.s >= 4)

  return (
    <div className={css.root} data-night={night || undefined} data-view={skill ? 'skill' : done ? 'done' : 'home'}
      onClickCapture={(e) => { if (sound && !awake && !(e.target as Element).closest('[data-sound]')) wake() }}>
      <header className={css.bar}>
        <a className={css.brand} href="#" onClick={(e) => { e.preventDefault(); go('') }}>Sukoon<span>by Kirana</span></a>
        <button className={css.help} type="button" onClick={() => help.current?.showModal()}>Get help now</button>
      </header>

      <div className={css.scene}>
        <canvas ref={cv} role="img" aria-label={skill ? `Animated guide: ${skill.steps.join(' ')}` : 'A person sitting under a shop awning, breathing slowly'} />
        {showCue && !paused && (
          <div className={css.cue}>
            <p key={cue?.cue} aria-live={slowBeat ? 'polite' : 'off'}>{cue?.cue ?? beats[0].cue}</p>
            {cue?.count != null && <b aria-hidden="true">{cue.count}</b>}
          </div>
        )}
        <div className={css.tools}>
          <button type="button" data-sound onClick={() => { if (audible) { snd.current?.mute(); setSound(false) } else { setSound(true); wake() } }} aria-label={audible ? 'Turn sound off' : 'Turn sound on'}><Icon d={audible ? 'M4 9.5v5h3.500l4.5 4v-13l-4.5 4zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.500a7.8 7.8 0 0 1 0 11' : 'M4 9.5v5h3.500l4.5 4v-13l-4.5 4zM16 9.500l5 5M21 9.500l-5 5'} /></button>
          <button type="button" onClick={() => setPlay(paused)} aria-label={paused ? 'Play animation' : 'Pause animation'}><Icon d={paused ? 'M8 5.5v13l10.5-6.5z' : 'M7 5h3.4v14H7zM13.6 5H17v14h-3.4z'} fill /></button>
          <button type="button" onClick={() => setNight(!night)} aria-label={night ? 'Switch to day' : 'Switch to night'}><Icon d={night ? 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19' : 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z'} /></button>
        </div>
      </div>

      <main className={css.panel} ref={panel}>
        {!feeling && (
          <>
            <h1 tabIndex={-1}>What’s it like right now?</h1>
            <p className={css.lead}>Pick the closest one. You’ll get one short thing to try, and someone to do it with.</p>
            <ul className={css.feelings}>
              {(Object.keys(FEELINGS) as FeelingId[]).map((k, i) => (
                <li key={k}><button type="button" onClick={() => go(k)}><Mood mood={FEELINGS[k].mood} seed={i + 1} still={paused} /><span><b>{FEELINGS[k].name}</b><small>{FEELINGS[k].hint}</small></span></button></li>
              ))}
            </ul>
            <fieldset className={css.who}>
              <legend>Sit with</legend>
              {(['vanshika', 'jai'] as const).map((k) => <label key={k}><input type="radio" name="who" checked={look === k} onChange={() => setLook(k)} /><span>{k === 'vanshika' ? 'Vanshika' : 'Jai'}</span></label>)}
            </fieldset>
            <p className={css.small}>Free, with no sign-up. What you type here stays on your screen. Sukoon is for getting through a hard moment. It isn’t therapy or a crisis service.</p>
            <p className={css.small}>Want someone to talk to regularly? <a href="https://kiranacounselling.com/onboarding">See Kirana’s affordable therapy</a></p>
          </>
        )}

        {feeling && skill && (
          <>
            <button className={css.back} type="button" onClick={() => go('')}>← {feeling.name}</button>
            <p className={css.say}>{feeling.say}</p>
            <h1 tabIndex={-1}>{skill.name}</h1>
            <p className={css.length}>{skill.length}</p>
            {id === 'stream' ? <LeafForm add={(x) => { setPlay(true); stage.current?.addLeaf(x); snd.current?.plop() }} /> : id === 'senses' ? <Senses key={hash} ring={(k) => snd.current?.found(k)} /> : null}
            <ol className={css.steps}>{skill.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            {skill.care && <p className={css.care}>{skill.care}</p>}
            <div className={css.actions}>
              <button className={css.primary} type="button" onClick={() => go(`${fid}/done/${n + 1}`)}>I’ve done this one</button>
              <button className={css.second} type="button" onClick={() => go(`${fid}/${(n + 1) % feeling.skills.length + 1}`)}>Try something else</button>
            </div>
            <details className={css.why}><summary>Why this can help</summary><p>{skill.why}</p></details>
          </>
        )}

        {feeling && done && (
          <>
            <h1 tabIndex={-1}>How is it now?</h1>
            <p className={css.lead}>Any answer is fine. Sometimes it takes two or three goes.</p>
            <div className={css.actions}>
              <button className={css.primary} type="button" onClick={() => go('')}>A little easier</button>
              <button className={css.second} type="button" onClick={() => go(`${fid}/${(Number(from) || 1) % feeling.skills.length + 1}`)}>About the same, show me another</button>
              <button className={css.second} type="button" onClick={() => help.current?.showModal()}>Worse, I need someone</button>
            </div>
            <p className={css.small}>If this happens often, talking to someone can help. <a href="https://kiranacounselling.com/onboarding">See Kirana’s affordable therapy</a></p>
          </>
        )}
      </main>

      <dialog className={css.sheet} ref={help} aria-labelledby="help-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
        <div>
          <h2 id="help-title">Talk to someone now</h2>
          <p>If you might hurt yourself or someone else, or you are in danger, please call. You don’t need to know what to say.</p>
          <a href="tel:14416"><span><b>Tele-MANAS</b><small>Free mental health support, day and night, in many Indian languages</small></span><strong>14416</strong></a>
          <a href="tel:18008914416"><span><b>Tele-MANAS, other number</b><small>If 14416 doesn’t connect</small></span><strong>1800 891 4416</strong></a>
          <a href="tel:112"><span><b>Emergency</b><small>Police, ambulance, fire</small></span><strong>112</strong></a>
          <p>If you can, move closer to another person, or message someone you trust: “Can you stay with me for a bit?”</p>
          <button className={css.second} type="button" onClick={() => help.current?.close()}>Close</button>
        </div>
      </dialog>
    </div>
  )
}

function Icon({ d, fill }: { d: string; fill?: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
}

function LeafForm({ add }: { add: (s: string) => void }) {
  const [v, setV] = useState('')
  const send = (e: FormEvent) => { e.preventDefault(); const s = v.trim(); if (!s) return; add(s); setV(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  return (
    <form className={css.leaf} onSubmit={send}>
      <label htmlFor="thought">A thought that keeps coming back</label>
      <div><input id="thought" value={v} onChange={(e) => setV(e.target.value)} maxLength={48} autoComplete="off" placeholder="I’m going to mess this up" /><button type="submit" disabled={!v.trim()}>Let it float</button></div>
      <small>It isn’t saved or sent anywhere.</small>
    </form>
  )
}

function Senses({ ring }: { ring: (n: number) => void }) {
  const [at, setAt] = useState(0), [got, setGot] = useState(0)
  if (at >= SENSES.length) return <p className={css.found} role="status">That’s all fifteen. You’re here, in this room.</p>
  const s = SENSES[at]
  const hit = () => { ring(got); if (got + 1 < s.n) setGot(got + 1); else { setAt(at + 1); setGot(0) } }
  return (
    <div className={css.senses}>
      <p aria-live="polite">Find <b>{s.n}</b> {s.what}</p>
      <button type="button" onClick={hit} aria-label={`Found one. ${got} of ${s.n} so far`}>
        <span className={css.dots} aria-hidden="true">{Array.from({ length: s.n }, (_, i) => <i key={i} data-on={i < got || undefined} />)}</span>Found one
      </button>
    </div>
  )
}
