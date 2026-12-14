import type { SceneId } from './art/scenes'

export type Skill = { name: string; scene: SceneId; length: string; steps: string[]; why: string; care?: string }

export const SKILLS = {
  breathe: { name: 'Longer out than in', scene: 'breathe', length: '1–2 minutes', steps: ['Rest a hand on your belly.', 'Breathe in gently for 4, then out for 6.', 'Don’t force it. A small breath is fine.'], why: 'An easy, longer breath out helps the body shift towards rest.', care: 'If you feel dizzy, go back to your normal breathing.' },
  hug: { name: 'Butterfly taps', scene: 'hug', length: '1 minute', steps: ['Cross your arms, a hand on each upper arm.', 'Tap one side, then the other.', 'Keep it slow, like a relaxed walk.'], why: 'A slow, even rhythm gives your attention one small thing to hold.' },
  hum: { name: 'One low hum', scene: 'hum', length: '5 hums', steps: ['Put a hand on your chest.', 'Breathe in, then hum all the way out.', 'Feel the buzz under your palm.'], why: 'Humming makes your breath out longer without any counting.' },
  squeeze: { name: 'Squeeze and drop', scene: 'squeeze', length: '3 rounds', steps: ['Make fists. Pull your shoulders up.', 'Hold for 5, firm but not painful.', 'Let everything fall at once.'], why: 'Muscles are easier to relax just after you tighten them.', care: 'Skip any part of the body that is sore or injured.' },
  cloth: { name: 'Something cool', scene: 'cloth', length: '30 seconds', steps: ['Wet a cloth or handkerchief with cool water.', 'Hold it to your cheeks.', 'Keep breathing. Pay attention to the cool.'], why: 'A clear, cool sensation can pull your attention out of the rush.', care: 'Cool, not icy. Skip this if you have a heart condition.' },
  sip: { name: 'A warm cup', scene: 'sip', length: '2 minutes', steps: ['Hold something warm: chai, or just water.', 'Feel the heat in your fingers.', 'Take small sips and follow each one down.'], why: 'Warmth, smell and taste give you something real to come back to.' },
  look: { name: 'Look around, slowly', scene: 'look', length: '1 minute', steps: ['Turn your head gently to one side.', 'Let your eyes rest on one ordinary thing.', 'Then go slowly the other way.'], why: 'Taking in the room can remind you where you are, and that it is now.' },
  senses: { name: 'Five, four, three, two, one', scene: 'look', length: '2 minutes', steps: ['Look around you and find each one.', 'Say it out loud if you can.', 'Tap a dot each time.'], why: 'Looking for small details gives a busy mind a different job.' },
  heart: { name: 'A kind hand', scene: 'heart', length: '1 minute', steps: ['Rest one hand on your chest, one on your belly.', 'Read the words slowly, or use your own.', 'Talk to yourself as you would to a friend.'], why: 'Kind words and a steady touch are often easier to take in than advice.' },
  shake: { name: 'Shake it out', scene: 'shake', length: '2 rounds', steps: ['Stand up and shake your hands loose.', 'Let it spread to your arms and knees.', 'Stop, and notice what changed.'], why: 'Anger and fear get the body ready to move, so let it move.', care: 'Sit and shake just your hands if you feel unsteady.' },
  stretch: { name: 'Up and over', scene: 'stretch', length: '3 rounds', steps: ['Float your arms up as you breathe in.', 'Lean a little each way.', 'Let your arms drift down as you breathe out.'], why: 'A gentle stretch can wake up a body that has gone heavy or still.' },
  feet: { name: 'Feet on the floor', scene: 'feet', length: '1 minute', steps: ['Stand or sit with both feet flat.', 'Press down for 5, then soften.', 'Sway a little and feel your weight move.'], why: 'Pressure through your feet is a simple signal of where your body is.' },
  stream: { name: 'Leaves on a stream', scene: 'stream', length: '2 minutes', steps: ['Type a thought that keeps coming back.', 'Put it on a leaf.', 'Watch it go. If it returns, give it another leaf.'], why: 'You don’t have to win the argument. You can let a thought pass by.' },
} satisfies Record<string, Skill>
export type SkillId = keyof typeof SKILLS

export const FEELINGS = {
  toomuch: { name: 'It’s all too much', hint: 'panic, overwhelm', say: 'Start with your body. The thinking can wait.', skills: ['hug', 'breathe', 'cloth', 'hum'], mood: { wob: 1, speed: 2.6, spike: 0.55, rings: 4, tint: '#A62B4E' } },
  racing: { name: 'My mind won’t stop', hint: 'looping, overthinking', say: 'You don’t need to solve it now. Just loosen its grip.', skills: ['stream', 'senses', 'hum', 'breathe'], mood: { wob: 0.5, speed: 4, spike: 0, rings: 6, tint: '#6B3567' } },
  pounding: { name: 'My heart is pounding', hint: 'tight chest, shaky', say: 'Chest pain, or feeling faint? Get medical help first.', skills: ['breathe', 'hum', 'squeeze', 'feet'], mood: { wob: 0.25, speed: 1.5, spike: 0, rings: 3, tint: '#C2473F' } },
  angry: { name: 'I’m so angry', hint: 'hot, ready to burst', say: 'Give it somewhere safe to go. Talking can come later.', skills: ['shake', 'squeeze', 'cloth', 'breathe'], mood: { wob: 0.8, speed: 1.9, spike: 1, rings: 3, tint: '#C9622B' } },
  faraway: { name: 'Numb or far away', hint: 'foggy, unreal, frozen', say: 'No need to force anything. Small and gentle is enough.', skills: ['feet', 'sip', 'look', 'stretch'], mood: { wob: 0.35, speed: 0.35, spike: 0, rings: 5, tint: '#4F6B41' } },
  heavy: { name: 'Low and heavy', hint: 'sad, tired, alone', say: 'You can do this sitting down. One small thing.', skills: ['heart', 'sip', 'stretch', 'breathe'], mood: { wob: 0.3, speed: 0.5, spike: 0, rings: 2, tint: '#7A5C4E' } },
} satisfies Record<string, { name: string; hint: string; say: string; skills: SkillId[]; mood: Mood }>
export type Mood = { wob: number; speed: number; spike: number; rings: number; tint: string }
export type FeelingId = keyof typeof FEELINGS

export const SENSES = [{ n: 5, what: 'things you can see' }, { n: 4, what: 'things you can touch' }, { n: 3, what: 'things you can hear' }, { n: 2, what: 'things you can smell' }, { n: 1, what: 'thing you can taste' }]
