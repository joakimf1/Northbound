// Quest marks over residents' heads (owner request, 2026-12-20): '!' over
// someone with a new task for the player, '?' over someone with whom a task
// can be moved on or finished now. Read from what each resident would offer
// in conversation right now (the same rules as src/npc/dialogue.ts): quest
// steps through the quest book, and a few errands outside it. Daily needs
// are left out on purpose: someone needs something most days, and a mark
// over half the village says nothing. Pure; src/character/residents.ts
// draws the marks.
import type { GameState } from '../save/session.ts'
import { residents } from '../world/roster.ts'
import { conversationFor } from './conversations.ts'
import { quests } from './missing-boat.ts'
import { topics } from './topics.ts'

export type Mark = '!' | '?'

/** Topics outside the quest book that are an errand to begin or to finish. */
export const errands: Readonly<Record<string, Mark>> = {
  // The first day (src/npc/first-day.ts).
  'hallvard-letter': '!',
  'ragnar-letter': '?',
  'take-smallholding': '!',
  // Sigrid's basket for the market (src/npc/market-job.ts).
  'barley-job': '!',
  'deliver-barley': '?',
  // The Thing is gathered (src/npc/thing.ts).
  thing: '!',
  // Silver waiting: the hall's knarr came home with your share.
  'knarr-pay': '?',
}

type Chat = ReturnType<typeof topics>

/** The mark over one resident, or undefined. '?' wins over '!'. */
export function markFor(game: GameState, speaker: string, chat: Chat = topics(game)): Mark | undefined {
  const conversation = conversationFor(speaker)
  if (!conversation) return undefined
  let mark: Mark | undefined
  for (const t of conversation.topics) {
    if (!game.standing.meets(speaker, t.when) || !chat.offers(speaker, t.id)) continue
    if (t.once && game.standing.has(`asked:${speaker}:${t.id}`)) continue
    const m = quests.mark(game, speaker, t.id) ?? errands[t.id]
    if (m === '?') return '?'
    if (m) mark = m
  }
  return mark
}

/** Every resident with a mark. */
export function questMarks(game: GameState): Map<string, Mark> {
  const chat = topics(game)
  const marks = new Map<string, Mark>()
  for (const r of residents) {
    const m = markFor(game, r.id, chat)
    if (m) marks.set(r.id, m)
  }
  return marks
}
