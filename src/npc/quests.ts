// Authored quests as data: stages, clues and the steps that move between them.
// A step belongs to a speaker and a topic (a dialogue topic in
// conversations.ts) or to a place (K at a spot, e.g. the East Landing
// harbour). It is offered only in its stages, with the clues it needs and
// without the ones it lacks. Taking it may refuse (not enough silver), apply
// effects, set clues and move the quest on.
//
// The stage is kept in the world deltas under the quest's `state` id. Clues
// are standing flags, so dialogue `when` conditions can read them too. The
// standing quest state follows: 'active' once begun, 'done' at the end.
// Pure apart from the GameState it is given.
import type { GameState } from '../save/session.ts'

export interface QuestStep {
  /** A resident id for a dialogue topic, or a place id for K. */
  at: string
  /** The dialogue topic id; for a place, omit. */
  topic?: string
  /** Stages in which this step is offered ('none' before the quest begins). */
  from: readonly string[]
  /** Clues that must be known, and clues that hide the step once known. */
  needs?: readonly string[]
  lacks?: readonly string[]
  /** Further condition, e.g. a date. */
  when?: (game: GameState) => boolean
  /** The K prompt at a place. */
  prompt?: string
  /** A reason the step cannot be taken now; nothing changes. */
  refuse?: (game: GameState) => string | undefined
  /** Effects: silver, friendship and so on. */
  run?: (game: GameState) => void
  /** What the speaker says, or what happens at the place. */
  say: string | ((game: GameState) => string)
  /** Clues learned. */
  learns?: readonly string[]
  /** The next stage. */
  to?: string
}

export interface QuestDefinition {
  /** Standing quest id, e.g. 'ravnhavn:quest/missing-boat'. */
  id: string
  /** World-delta id for the stage. */
  state: string
  title: string
  /** Journal line per stage; may read clues. */
  notes: Record<string, string | ((game: GameState) => string)>
  /** Stages that end the quest. */
  ends: readonly string[]
  steps: readonly QuestStep[]
}

/** The standing flag that records a clue: '<quest name>:<clue>'. */
export const clue = (quest: QuestDefinition, name: string) => `${quest.id.split('/').pop()}:${name}`

export function stageOf(game: GameState, quest: QuestDefinition) {
  const saved = game.deltas.get(quest.state)
  return typeof saved === 'string' && saved in quest.notes ? saved : 'none'
}
export const knows = (game: GameState, quest: QuestDefinition, name: string) =>
  game.standing.has(clue(quest, name))

function open(game: GameState, quest: QuestDefinition, step: QuestStep) {
  const stage = stageOf(game, quest)
  return (
    step.from.includes(stage) &&
    (step.needs ?? []).every((n) => knows(game, quest, n)) &&
    !(step.lacks ?? []).some((n) => knows(game, quest, n)) &&
    (step.when?.(game) ?? true)
  )
}

function take(game: GameState, quest: QuestDefinition, step: QuestStep, speaker?: string) {
  const refusal = step.refuse?.(game)
  if (refusal) return refusal
  step.run?.(game)
  for (const name of step.learns ?? []) game.standing.apply(speaker ?? step.at, { kind: 'flag', id: clue(quest, name) })
  if (step.to) {
    game.deltas.set(quest.state, step.to)
    const state = quest.ends.includes(step.to) ? 'done' : 'active'
    if (game.standing.quest(quest.id) !== state)
      game.standing.apply(speaker ?? step.at, { kind: 'quest', id: quest.id, state })
  }
  return typeof step.say === 'function' ? step.say(game) : step.say
}

export function questBook(quests: readonly QuestDefinition[]) {
  const all = quests.flatMap((quest) => quest.steps.map((step) => ({ quest, step })))
  const topical = new Set(all.filter((s) => s.step.topic).map((s) => s.step.at + ' ' + s.step.topic))
  const find = (game: GameState, at: string, topic?: string) =>
    all.find((s) => s.step.at === at && s.step.topic === topic && open(game, s.quest, s.step))

  return {
    /** Dialogue: hides quest topics that have no open step. */
    offers(game: GameState, speaker: string, topic: string) {
      return !topical.has(speaker + ' ' + topic) || find(game, speaker, topic) !== undefined
    },
    reply(game: GameState, speaker: string, topic: string) {
      const found = find(game, speaker, topic)
      return found && take(game, found.quest, found.step, speaker)
    },
    /** The K prompt at a place, if a quest step is open there. */
    placePrompt(game: GameState, place: string) {
      return find(game, place)?.step.prompt
    },
    placeWork(game: GameState, place: string) {
      const found = find(game, place)
      return found && take(game, found.quest, found.step)
    },
    /**
     * The mark over a speaker for this topic (src/npc/quest-marks.ts): '!'
     * when an open step would begin its quest, '?' when it would move a quest
     * under way on (a new stage or a new clue). A step that would refuse now
     * (too little silver, too little skill) marks nothing.
     */
    mark(game: GameState, speaker: string, topic: string): '!' | '?' | undefined {
      let mark: '!' | undefined
      for (const s of all) {
        if (s.step.at !== speaker || s.step.topic !== topic || !open(game, s.quest, s.step)) continue
        const moves = s.step.to !== undefined || (s.step.learns ?? []).some((n) => !knows(game, s.quest, n))
        if (!moves || s.step.refuse?.(game)) continue
        if (stageOf(game, s.quest) !== 'none') return '?'
        mark = '!'
      }
      return mark
    },
    /** Journal lines for quests under way. */
    notes(game: GameState) {
      return quests.flatMap((quest) => {
        const stage = stageOf(game, quest)
        if (stage === 'none' || quest.ends.includes(stage)) return []
        const note = quest.notes[stage]!
        return [`${quest.title} · ${typeof note === 'function' ? note(game) : note}`]
      })
    },
  }
}
