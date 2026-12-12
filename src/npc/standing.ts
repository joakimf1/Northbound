// Where the player stands with Ravnhavn: friendship (negative is rivalry) per
// resident, story flags and quest states. Pure data with JSON round-trips so
// the save system (task 6) can store it. Dialogue choices read and change it
// through conditions and effects; other systems listen for effects such as
// 'trade' that they implement.

export type QuestState = 'offered' | 'active' | 'done' | 'declined'

export type Effect =
  /** Changes the speaker's friendship by `delta` (clamped to ±100). */
  | { kind: 'friendship'; delta: number }
  | { kind: 'flag'; id: string }
  | { kind: 'quest'; id: string; state: QuestState }
  /** Asks the game to open trade with the speaker (no shop exists yet). */
  | { kind: 'trade' }

export interface Condition {
  /** Friendship with the speaker at least this much… */
  friendship?: number
  /** …or below this (rivals only). */
  below?: number
  flag?: string
  notFlag?: string
  quest?: { id: string; state: QuestState | 'none' }
}

export type Attitude = 'friend' | 'neutral' | 'rival'

export interface StandingData {
  friendship: Record<string, number>
  flags: string[]
  quests: Record<string, QuestState>
}

/** Friendship from which a resident counts as a friend (or, negated, rival). */
export const friendAt = 30

export class Standing {
  private friendship = new Map<string, number>()
  private flags = new Set<string>()
  private quests = new Map<string, QuestState>()
  private listeners = new Set<(speaker: string, effect: Effect) => void>()

  friendshipWith(id: string) {
    return this.friendship.get(id) ?? 0
  }

  attitude(id: string): Attitude {
    const f = this.friendshipWith(id)
    return f >= friendAt ? 'friend' : f <= -friendAt ? 'rival' : 'neutral'
  }

  has(flag: string) {
    return this.flags.has(flag)
  }

  quest(id: string): QuestState | 'none' {
    return this.quests.get(id) ?? 'none'
  }

  meets(speaker: string, c: Condition | undefined) {
    if (!c) return true
    const f = this.friendshipWith(speaker)
    if (c.friendship !== undefined && f < c.friendship) return false
    if (c.below !== undefined && f >= c.below) return false
    if (c.flag !== undefined && !this.flags.has(c.flag)) return false
    if (c.notFlag !== undefined && this.flags.has(c.notFlag)) return false
    if (c.quest && this.quest(c.quest.id) !== c.quest.state) return false
    return true
  }

  apply(speaker: string, effect: Effect) {
    if (effect.kind === 'friendship') {
      const next = this.friendshipWith(speaker) + effect.delta
      this.friendship.set(speaker, Math.max(-100, Math.min(100, next)))
    } else if (effect.kind === 'flag') this.flags.add(effect.id)
    else if (effect.kind === 'quest') this.quests.set(effect.id, effect.state)
    for (const listen of this.listeners) listen(speaker, effect)
  }

  /** Hears every applied effect, e.g. to open trade. Returns an unsubscribe. */
  listen(listener: (speaker: string, effect: Effect) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Replaces this standing's contents with another's (loading a save). */
  adopt(other: Standing) {
    this.friendship = new Map(other.friendship)
    this.flags = new Set(other.flags)
    this.quests = new Map(other.quests)
  }

  toJSON(): StandingData {
    return {
      friendship: Object.fromEntries(this.friendship),
      flags: [...this.flags],
      quests: Object.fromEntries(this.quests),
    }
  }

  static from(data: Partial<StandingData> | undefined) {
    const s = new Standing()
    for (const [id, v] of Object.entries(data?.friendship ?? {}))
      if (Number.isFinite(v)) s.friendship.set(id, Math.max(-100, Math.min(100, v)))
    for (const flag of data?.flags ?? []) if (typeof flag === 'string') s.flags.add(flag)
    const states: QuestState[] = ['offered', 'active', 'done', 'declined']
    for (const [id, v] of Object.entries(data?.quests ?? {}))
      if (states.includes(v)) s.quests.set(id, v)
    return s
  }
}
