// A conversation with one resident: a greeting, then a menu of topics the
// player can ask about, each a few lines long. Topics can depend on the
// player's standing (friendship, flags, quests) and change it when chosen.
// Pure state, no DOM; src/ui/talk.ts shows `view` and calls `advance` and
// `choose`.
import { Standing, type Condition, type Effect } from './standing.ts'

export interface Topic {
  /** Stable within the conversation, e.g. 'work'. */
  id: string
  /** What the player says. */
  prompt: string
  lines: readonly string[]
  /** Offered only when the standing meets this. */
  when?: Condition
  /** Applied when chosen. */
  effects?: readonly Effect[]
  /** Gone from the menu once chosen (this conversation and later ones). */
  once?: boolean
}

export interface Conversation {
  /** Resident id from src/world/roster.ts. */
  speaker: string
  greeting: readonly string[]
  /** Said instead of `greeting` once the player has met them. */
  again?: readonly string[]
  /** Said instead when they count the player as a friend or a rival. */
  friend?: readonly string[]
  rival?: readonly string[]
  topics: readonly Topic[]
  farewell: string
}

export type DialogueView =
  | { kind: 'line'; text: string; more: boolean }
  | {
      kind: 'menu'
      options: { id: string; prompt: string; asked: boolean }[]
    }
  | { kind: 'closed' }

export const farewellId = 'farewell'

/** The flag set once the player has spoken with a resident. */
export const metFlag = (speaker: string) => 'met:' + speaker
const askedFlag = (speaker: string, topic: string) =>
  'asked:' + speaker + ':' + topic

export class Dialogue {
  private queue: string[]
  private index = 0
  private closing = false
  private open = true
  readonly asked = new Set<string>()
  readonly conversation: Conversation
  private readonly respond:
    ((speaker: string, topic: string) => string | undefined) | undefined
  private readonly promptFor:
    ((speaker: string, topic: string) => string | undefined) | undefined
  readonly standing: Standing
  private readonly offers:
    ((speaker: string, topic: string) => boolean) | undefined

  constructor(
    conversation: Conversation,
    standing = new Standing(),
    respond?: (speaker: string, topic: string) => string | undefined,
    promptFor?: (speaker: string, topic: string) => string | undefined,
    /** Hides topics that depend on game state beyond standing (e.g. today's need). */
    offers?: (speaker: string, topic: string) => boolean,
    /** Said in place of the greeting, e.g. a word about the player's rank (src/npc/rank-talk.ts). */
    hail?: string,
  ) {
    this.conversation = conversation
    this.respond = respond
    this.promptFor = promptFor
    this.offers = offers
    this.standing = standing
    const { speaker } = conversation
    const attitude = standing.attitude(speaker)
    this.queue = hail ? [hail] : [
      ...((attitude === 'friend' && conversation.friend) ||
        (attitude === 'rival' && conversation.rival) ||
        (standing.has(metFlag(speaker)) && conversation.again) ||
        conversation.greeting),
    ]
    standing.apply(speaker, { kind: 'flag', id: metFlag(speaker) })
  }

  private available() {
    const { speaker, topics } = this.conversation
    return topics.filter(
      (t) =>
        this.standing.meets(speaker, t.when) &&
        (this.offers?.(speaker, t.id) ?? true) &&
        !(t.once && this.standing.has(askedFlag(speaker, t.id))),
    )
  }

  get view(): DialogueView {
    if (!this.open) return { kind: 'closed' }
    if (this.index < this.queue.length)
      return {
        kind: 'line',
        text: this.queue[this.index]!,
        more: this.index < this.queue.length - 1 || !this.closing,
      }
    return {
      kind: 'menu',
      options: [
        ...this.available().map(({ id, prompt }) => ({
          id,
          prompt: this.promptFor?.(this.conversation.speaker, id) ?? prompt,
          asked: this.asked.has(id),
        })),
        { id: farewellId, prompt: 'Farewell.', asked: false },
      ],
    }
  }

  /** True while the resident is saying a line (for their talk animation). */
  get speaking() {
    return this.open && this.index < this.queue.length
  }

  get closed() {
    return !this.open
  }

  /** Moves past the current line; after the farewell it closes. */
  advance() {
    if (!this.open || this.index >= this.queue.length) return
    this.index++
    if (this.closing && this.index >= this.queue.length) this.open = false
  }

  /** Picks a menu option by id. Ignored unless the menu offers it. */
  choose(id: string) {
    const view = this.view
    if (view.kind !== 'menu' || !view.options.some((o) => o.id === id)) return
    if (id === farewellId) {
      this.queue = [this.conversation.farewell]
      this.index = 0
      this.closing = true
      return
    }
    const topic = this.conversation.topics.find((t) => t.id === id)!
    const { speaker } = this.conversation
    this.asked.add(id)
    this.standing.apply(speaker, { kind: 'flag', id: askedFlag(speaker, id) })
    for (const effect of topic.effects ?? [])
      this.standing.apply(speaker, effect)
    const reply = this.respond?.(speaker, topic.id)
    this.queue = reply === undefined ? [...topic.lines] : [reply]
    this.index = 0
  }

  /** Leaves at once, e.g. on Escape. */
  close() {
    this.open = false
  }
}
