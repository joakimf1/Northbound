// Backgrounds at New Game (night list item 6): who the player was before they
// came north with Ragnar's letter. Chosen on the arrival card. Each gives a
// few belongings, a head start in one skill and one resident's goodwill, and
// Hallvard reads a line about it in the letter. None gives fishing or trade
// experience, which the first day's steps read as progress
// (src/npc/first-day.ts). Hash starts and old saves have no background.
// Values are PROPOSED balance; the text is working text, not approved lore.
import type { GameState } from '../save/session.ts'
import { practice, type Skill } from '../simulation/skills.ts'

export const backgroundId = 'ravnhavn:player/background'

export interface Background {
  id: 'farmhand' | 'hunter' | 'trader'
  name: string
  /** One line for the arrival card. */
  summary: string
  /** What Ragnar's letter adds, read by Hallvard: "…in want of land, <letter>." */
  letter: string
  /** The resident who takes to you. */
  friend: string
  give: readonly (readonly [item: string, count: number])[]
  skill?: readonly [Skill, number]
}

export const backgrounds: readonly Background[] = [
  {
    id: 'farmhand',
    name: 'Farmhand',
    summary: 'Five summers in Ragnar’s fields. Seed barley, a start at farming, and Sigrid’s goodwill.',
    letter: 'and that you know a plough from a harrow',
    friend: 'ravnhavn:npc/farmer-woman',
    give: [['northbound:barley-seed', 6]],
    skill: ['farming', 5],
  },
  {
    id: 'hunter',
    name: 'Hunter’s child',
    summary: 'Raised on the hill above his farm. Ten more arrows, a start at archery, and Ketil’s goodwill.',
    letter: 'and that you can hit what you aim at',
    friend: 'ravnhavn:npc/hunter',
    give: [['northbound:arrow', 10]],
    // Below Ketil's elk threshold (elk-hunt.ts readyAt 6), so the elk still
    // asks for a little practice.
    skill: ['archery', 4],
  },
  {
    id: 'trader',
    name: 'Trader’s runner',
    summary: 'You kept a coast trader’s tallies. Fifteen silver and Asmund’s goodwill.',
    letter: 'and that you can count better than most',
    friend: 'ravnhavn:npc/merchant',
    give: [['northbound:silver-penny', 15]],
  },
]

/** The friendship a background's resident starts at. */
export const goodwill = 10

export function backgroundOf(game: GameState) {
  const saved = game.deltas.get(backgroundId)
  return backgrounds.find((b) => b.id === saved)
}

/** Applies a background once; a second choice in the same game is ignored. */
export function chooseBackground(game: GameState, id: string) {
  const chosen = backgrounds.find((b) => b.id === id)
  if (!chosen || backgroundOf(game)) return false
  game.deltas.set(backgroundId, chosen.id)
  for (const [item, count] of chosen.give) game.bag.inventory.addAll({ item, count })
  if (chosen.skill) practice(game, chosen.skill[0], chosen.skill[1])
  game.standing.apply(chosen.friend, { kind: 'friendship', delta: goodwill })
  return true
}
