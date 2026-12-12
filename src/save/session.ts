// The running game's saving: one GameState, an autosave every minute of play,
// a manual slot, and "the newest save to continue from". No DOM and no
// three.js, so it is tested against the in-memory store.
import { WorldClock } from '../simulation/calendar.ts'
import { WorldDeltas } from './world-deltas.ts'
import { Standing } from '../npc/standing.ts'
import { starterBag, registry, type Bag } from '../items/kit.ts'
import {
  captureSave,
  restoreSave,
  defaultCharacter,
  type SaveFile,
  type SaveData,
} from './format.ts'
import type { SaveStore } from './store.ts'

export const autosaveSlot = 'auto'
export const manualSlot = 'manual-1'
/** Real seconds of play between autosaves. */
export const autosaveEvery = 60

export interface GameState {
  clock: WorldClock
  bag: Bag
  standing: Standing
  deltas: WorldDeltas
  playSeconds: number
  character: string
  /** Whether the weapon is drawn; the game updates it before saving. */
  drawn: boolean
}

/** A new game starts at 07:45, like the daylight preview (world/daylight.ts). */
export const startSeconds = 7.75 * 3600

/**
 * `clock` lets the game share the clock that already drives daylight and
 * weather, so the saved time is the time on screen.
 */
export function newGame(
  character = defaultCharacter,
  clock = new WorldClock({ seconds: startSeconds }),
): GameState {
  return {
    clock,
    bag: starterBag(),
    standing: new Standing(),
    deltas: new WorldDeltas(),
    playSeconds: 0,
    character,
    drawn: false,
  }
}

/** Puts `state` back to a fresh game, in place. */
export function resetGame(state: GameState) {
  const fresh = newGame(state.character)
  state.bag.inventory.adopt(fresh.bag.inventory)
  state.bag.equipment.adopt(fresh.bag.equipment)
  state.standing.adopt(fresh.standing)
  // The time scale is a view preference, not part of the game.
  state.clock.state.seconds = startSeconds
  state.deltas = fresh.deltas
  state.playSeconds = 0
  state.drawn = false
}

/** Where the player is, as saved. */
export type Transform = NonNullable<SaveData['player']['transform']>

export function snapshot(
  state: GameState,
  transform: Transform | undefined,
  slot: string,
  label: string,
  now = new Date(),
): SaveFile {
  return captureSave(
    {
      clock: state.clock,
      inventory: state.bag.inventory,
      equipment: state.bag.equipment,
      deltas: state.deltas,
      standing: state.standing,
      character: state.character,
      drawn: state.drawn,
      ...(transform && { transform }),
    },
    { id: slot, label, playSeconds: state.playSeconds, now },
  )
}

/**
 * Loads a save into `state` in place, so the inventory panel, conversations
 * and the clock keep their references. Throws if the save is not valid; the
 * state is untouched then.
 */
export function load(state: GameState, file: SaveFile): Transform | undefined {
  const live = restoreSave(file, registry)
  state.bag.inventory.adopt(live.inventory)
  state.bag.equipment.adopt(live.equipment)
  state.standing.adopt(live.standing)
  state.clock.state.seconds = live.clock.state.seconds
  state.deltas = live.deltas
  state.playSeconds = file.playSeconds
  state.character = live.character
  state.drawn = live.drawn
  return live.transform
}

export function formatPlayTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export class Saver {
  private sinceAutosave = 0
  private writing: Promise<unknown> = Promise.resolve()
  /** The last failure, for a quiet notice; cleared by the next success. */
  error: string | undefined

  private readonly store: SaveStore
  private readonly capture: (slot: string, label: string) => SaveFile

  constructor(
    store: SaveStore,
    capture: (slot: string, label: string) => SaveFile,
  ) {
    this.store = store
    this.capture = capture
  }

  /** Call with the seconds of play that passed; autosaves on schedule. */
  tick(seconds: number) {
    this.sinceAutosave += seconds
    if (this.sinceAutosave >= autosaveEvery) void this.autosave()
  }

  autosave() {
    return this.save(autosaveSlot, 'Autosave')
  }

  manual() {
    return this.save(manualSlot, 'Manual save')
  }

  /** Saves are queued so two writes never overlap. */
  private save(slot: string, label: string) {
    this.sinceAutosave = 0
    const file = this.capture(slot, label)
    const run = this.writing.then(async () => {
      try {
        await this.store.write(file)
        this.error = undefined
        return true
      } catch (error) {
        this.error = (error as Error).message
        return false
      }
    })
    this.writing = run
    return run
  }

  /** The newest readable save, or undefined. */
  async latest(): Promise<SaveFile | undefined> {
    let list
    try {
      list = await this.store.list()
    } catch (error) {
      this.error = (error as Error).message
      return undefined
    }
    for (const entry of list) {
      if (!('savedAt' in entry)) continue
      try {
        const file = await this.store.read(entry.id)
        if (file) return file
      } catch {
        // Try the next one.
      }
    }
    return undefined
  }
}
