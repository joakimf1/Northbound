// "First day in Ravnhavn": the guide for a new player (the owner asked for
// it: "veldig vanskelig for en nybegynner å forstå sammenhengen"). You come
// north by boat with a letter from your kinsman Ragnar to Hallvard, the
// chieftain. Five steps, each teaching one thing: talk (Ulf), find someone
// (Hallvard), a job (Sigrid's barley), fishing and trade (Ottar, Asmund),
// and a home (the smallholding).
//
// Every step is read from the game state the systems already keep (the
// barley delivery, fishing and trade experience, the smallholding), so the
// steps can be done in any order and nothing is locked except one thing:
// while the guide runs, Hallvard gives the smallholding once you have earned
// your keep. The guide runs only in a game begun from the arrival card; old
// saves, hash starts and a skipped guide never see it. Pure apart from the
// GameState it is given. docs/FIRST_DAY.md has the design.
import type { GameState } from '../save/session.ts'
import { experience } from '../simulation/skills.ts'
import { chief, claimReply, hasHolding } from '../world/holding-state.ts'
import { residents } from '../world/roster.ts'
import { fishingGround } from '../seafaring/fishing.ts'
import { metFlag } from './dialogue.ts'
import { deliveryId } from './market-job.ts'
import { backgroundOf } from './backgrounds.ts'

export const guideId = 'ravnhavn:guide/first-day'
export const letter = 'northbound:letter-to-hallvard'
export const ulf = 'ravnhavn:npc/guard'
export const sigrid = 'ravnhavn:npc/farmer-woman'
export const asmund = 'ravnhavn:npc/merchant'
export const ottar = 'ravnhavn:npc/fisherman'
const line = 'northbound:fishing-line'
const askedUlf = 'first-day:asked-ulf'
const gaveLetter = 'first-day:letter'

type Guide = 'on' | 'skipped' | 'done'
const guide = (game: GameState): Guide | undefined => {
  const saved = game.deltas.get(guideId)
  return saved === 'on' || saved === 'skipped' || saved === 'done' ? saved : undefined
}

/** A new game from the arrival card: the guide starts, with the letter in the bag. */
export function arrive(game: GameState) {
  game.deltas.set(guideId, 'on')
  if (!game.bag.inventory.count(letter)) game.bag.inventory.addAll({ item: letter, count: 1 })
}

/** "I know Ravnhavn": no guide, no letter, Hallvard as before. */
export function skipGuide(game: GameState) {
  game.deltas.set(guideId, 'skipped')
  const held = game.bag.inventory.count(letter)
  if (held) game.bag.inventory.take(letter, held)
}

/** The guide is running: begun from the arrival card, and no home yet. */
export const guideActive = (game: GameState) => guide(game) === 'on' && !hasHolding(game)

/** Where a step points: a resident (followed live by the compass) or a place. */
export type Target = { resident: string } | { x: number; z: number; label: string }

export interface Step {
  id: 'ulf' | 'letter' | 'barley' | 'fish' | 'home'
  title: string
  done(game: GameState): boolean
}

const fished = (game: GameState) => experience(game).fishing > 0
const traded = (game: GameState) => experience(game).trade > 0
const lettered = (game: GameState) => game.standing.has(gaveLetter)
const barleyDone = (game: GameState) => game.standing.quest(deliveryId) === 'done'
const fishDone = (game: GameState) => fished(game) && traded(game)

export const steps: readonly Step[] = [
  { id: 'ulf', title: 'Ask Ulf where to find Hallvard', done: (g) => g.standing.has(askedUlf) || lettered(g) },
  { id: 'letter', title: 'Give Ragnar’s letter to Hallvard', done: lettered },
  { id: 'barley', title: 'Carry Sigrid’s barley to Asmund', done: barleyDone },
  { id: 'fish', title: 'Catch a cod and sell it to Asmund', done: fishDone },
  { id: 'home', title: 'Earn your home from Hallvard', done: hasHolding },
]

export interface Objective {
  /** 1–5. */
  number: number
  step: Step
  /** What to do now, in a few words, for the line on the screen. */
  short: string
  /** What to do and how, for the journal. */
  text: string
  target: Target
}

/** The step to do now and how, or undefined once the guide is over. */
export function objective(game: GameState): Objective | undefined {
  if (!guideActive(game)) return
  const index = steps.findIndex((s) => !s.done(game))
  if (index < 0) return
  const step = steps[index]!
  const at = (short: string, text: string, target: Target): Objective => ({ number: index + 1, step, short, text, target })
  switch (step.id) {
    case 'ulf':
      return at('Ask Ulf where Hallvard is', 'Ask Ulf, the guard on the shore path, where to find Hallvard. Walk up to him and press F to talk.', { resident: ulf })
    case 'letter':
      return at('Give the letter to Hallvard', 'Give Ragnar’s letter to Hallvard, the chieftain. By day he is at the gathering place above the pier.', { resident: chief })
    case 'barley':
      return game.standing.quest(deliveryId) === 'active'
        ? at('Carry the barley to Asmund', 'Carry Sigrid’s barley basket to Asmund at the market stall and ask him to pay for it.', { resident: asmund })
        : at('Ask Sigrid for work', 'Ask Sigrid at the farms whether she has work: she needs barley carried to market.', { resident: sigrid })
    case 'fish':
      if (!fished(game))
        return game.bag.inventory.count(line)
          ? at('Row out and catch a cod', 'Take Ottar’s skiff from the west side of the pier (F). Row to the cork buoy (W, A, S, D), press F to cast and F again when the float dips.', { x: fishingGround.x, z: fishingGround.z, label: 'Cod grounds' })
          : at('Borrow a line from Ottar', 'Ask Ottar on the pier to lend you a fishing line.', { resident: ottar })
      return at('Sell the cod to Asmund', 'Sell your cod to Asmund at the market: talk to him and choose trade.', { resident: asmund })
    case 'home':
      return at('Ask Hallvard for a home', 'Go back to Hallvard: you have earned your keep. Ask him for a place to make your home.', { resident: chief })
  }
}

/** What is still owed before Hallvard gives land, in his words. */
function stillToDo(game: GameState) {
  const left = [
    barleyDone(game) ? '' : 'Sigrid has barley that wants carrying to market',
    fishDone(game) ? '' : 'Ottar will lend you a line, and Asmund buys cod',
  ].filter(Boolean)
  return left.join('; ') + '.'
}

/** Dialogue replies for the guide's topics, and Hallvard's terms for land while it runs. */
export function guideReply(game: GameState, speaker: string, topic: string) {
  if (speaker === ulf && topic === 'hallvard-letter') {
    game.standing.apply(ulf, { kind: 'flag', id: askedUlf })
    return 'Hallvard? By day he sits at the gathering place, up the path from the pier, where the benches are. In the evening, the high seat in the longhouse. Mind the market crowd on the way. And welcome to Ravnhavn.'
  }
  if (speaker === chief && topic === 'ragnar-letter') {
    if (!game.bag.inventory.take(letter, 1)) return 'What letter?'
    game.standing.apply(chief, { kind: 'flag', id: gaveLetter })
    game.standing.apply(chief, { kind: 'friendship', delta: 5 })
    const past = backgroundOf(game)
    const read = `He breaks the seal and reads it twice. “Ragnar. He says you are honest, stubborn and in want of land${past ? ', ' + past.letter : ''}. There is a smallholding standing empty above the farms, and I would see it lived in.`
    return barleyDone(game) && fishDone(game)
      ? `${read} And I hear you have earned your keep already. Ask me for the place, then.”`
      : `${read} But land here goes to people who can feed themselves. Earn your keep first: ${stillToDo(game)} Then come back and ask me.”`
  }
  if (speaker === chief && topic === 'take-smallholding' && guideActive(game)) {
    if (!lettered(game)) {
      if (game.bag.inventory.count(letter))
        return 'You step off the boat and ask me for land? Who sends you? If you carry word from someone, let me see it.'
      game.standing.apply(chief, { kind: 'flag', id: gaveLetter })
    }
    if (barleyDone(game) && fishDone(game)) return claimReply(game, speaker, topic)
    return `Not yet. Show me you can earn your keep: ${stillToDo(game)}`
  }
}

/** Hides the guide's topics when they have nothing to say. */
export function offersGuide(game: GameState, speaker: string, topic: string) {
  if (speaker === ulf && topic === 'hallvard-letter') return guideActive(game) && !steps[0]!.done(game)
  if (speaker === chief && topic === 'ragnar-letter') return game.bag.inventory.count(letter) > 0
  return true
}

/** Marks the guide over once the smallholding is yours; true the first time. */
export function finishGuide(game: GameState) {
  if (guide(game) !== 'on' || !hasHolding(game)) return false
  game.deltas.set(guideId, 'done')
  return true
}

/** Where each resident is usually found, for the journal. */
export const haunts: Record<string, string> = {
  'ravnhavn:npc/chieftain': 'the gathering place by day, the longhouse in the evening',
  'ravnhavn:npc/wise-woman': 'the bench at the gathering place',
  'ravnhavn:npc/guard': 'the path between the shore and the meadow',
  'ravnhavn:npc/smith': 'the anvil at the forge',
  'ravnhavn:npc/shipwright': 'the boatyard',
  'ravnhavn:npc/fisherman': 'the pier',
  'ravnhavn:npc/merchant': 'his stall at the market',
  'ravnhavn:npc/farmer-woman': 'the farms, and the market',
  'ravnhavn:npc/hunter': 'the edge of the western wood, and the archery range',
  'ravnhavn:npc/labourer': 'his rounds: the pier head, the guard, the gathering place',
}

/** Everyone you have spoken to, with their trade and where to find them. */
export function peopleMet(game: GameState) {
  return residents
    .filter((r) => game.standing.has(metFlag(r.id)))
    .map((r) => ({ id: r.id, name: r.name, role: r.role, where: haunts[r.id] ?? 'about the village' }))
}
