// Skills that improve through use (GAME_DESIGN.md): no global level and no
// grind. Each skill has experience that only meaningful use adds; its rank
// rises quickly at first and levels off (1 − e^(−xp/scale)), so effects are
// noticeable early and never runaway. Stored in the world deltas, so saves
// keep them without a format change. Scales and effects are PROPOSED.
import type { GameState } from '../save/session.ts'

export const SKILLS = ['fishing', 'trade', 'farming', 'archery'] as const
export type Skill = (typeof SKILLS)[number]

export const skillNames: Record<Skill, string> = {
  fishing: 'Fishing',
  trade: 'Trade',
  farming: 'Farming',
  archery: 'Archery',
}

/** Experience at which a skill reaches 63 % of its rank. */
export const scale: Record<Skill, number> = {
  fishing: 30,
  trade: 50,
  farming: 10,
  archery: 60,
}

const stateId = 'ravnhavn:player/skills'

const titles = [
  [0.85, 'Master'],
  [0.65, 'Expert'],
  [0.4, 'Skilled'],
  [0.15, 'Able'],
  [0, 'Novice'],
] as const

export function rankOf(skill: Skill, xp: number) {
  return 1 - Math.exp(-Math.max(0, xp) / scale[skill])
}

export function titleOf(rank: number) {
  return titles.find(([at]) => rank >= at)![1]
}

export function experience(game: GameState): Record<Skill, number> {
  const saved = game.deltas.get(stateId)
  const data = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  return Object.fromEntries(
    SKILLS.map((s) => {
      const v = (data as Record<string, unknown>)[s]
      return [s, typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0]
    }),
  ) as Record<Skill, number>
}

export const rank = (game: GameState, skill: Skill) =>
  rankOf(skill, experience(game)[skill])

type Listener = (skill: Skill, title: string) => void
const listeners = new Set<Listener>()

/** Hears every new title, e.g. to tell the player. Returns an unsubscribe. */
export function onImprove(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Adds experience from use. Returns the new title when it changed. */
export function practice(game: GameState, skill: Skill, amount: number) {
  if (!(amount > 0)) return
  const xp = experience(game)
  const before = titleOf(rankOf(skill, xp[skill]))
  xp[skill] = Math.round((xp[skill] + amount) * 100) / 100
  game.deltas.set(stateId, xp)
  const after = titleOf(rankOf(skill, xp[skill]))
  if (after === before) return
  for (const listen of listeners) listen(skill, after)
  return after
}

export interface SkillView {
  skill: Skill
  name: string
  rank: number
  title: string
}

export function skillViews(game: GameState): SkillView[] {
  const xp = experience(game)
  return SKILLS.map((skill) => {
    const r = rankOf(skill, xp[skill])
    return { skill, name: skillNames[skill], rank: r, title: titleOf(r) }
  })
}

// Effects, each a small, readable change at full rank.

/** Seconds the float stays down before the cod gets away (2.7 → 4.2). */
export const biteWindow = (game: GameState) => 2.7 + 1.5 * rank(game, 'fishing')
/** Seconds before the next cast after a catch (9 → 5). */
export const castRest = (game: GameState) => 9 * (1 - 0.45 * rank(game, 'fishing'))
/** Better terms: up to 0.05 of the local price each way. */
export const bargain = (game: GameState) => 0.05 * rank(game, 'trade')
/** Extra measures at harvest: one more from Skilled. */
export const extraYield = (game: GameState) => (rank(game, 'farming') >= 0.4 ? 1 : 0)
/** Seconds to a full draw (0.85 → 0.6). */
export const drawTime = (game: GameState) => 0.85 * (1 - 0.3 * rank(game, 'archery'))
