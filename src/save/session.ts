// The running game's saving: one GameState, an autosave every minute of play,
// a manual slot, and "the newest save to continue from". No DOM and no
// three.js, so it is tested against the in-memory store.
import { WorldClock } from '../simulation/calendar.ts'
import { WorldDeltas } from './world-deltas.ts'
import { Standing } from '../npc/standing.ts'
import { inventoryCapacity, starterBag, registry, type Bag } from '../items/kit.ts'
import {
  captureSave,
  restoreSave,
  defaultCharacter,
  type SaveFile,
  type SaveData,
} from './format.ts'
import { requestPersistentStorage, type SaveStore } from './store.ts'
import { exportName, exportText } from './transfer.ts'

export const autosaveSlot = 'auto'
export const manualSlot = 'manual-1'
/** Real seconds of play between autosaves. */
export const autosaveEvery = 60
/** Holds an older autosave, so a damaged or regretted one has a save behind it. */
export const backupSlot = 'backup'
/** Real seconds of play between backups. */
export const backupEvery = 10 * 60
/** Hold games that another tab or a new game has replaced (store.ts). */
export const keptSlots = ['kept-1', 'kept-2', 'kept-3'] as const
const isKept = (id: string) => (keptSlots as readonly string[]).includes(id)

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
  const live = restoreSave(file, registry, inventoryCapacity)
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
  private sinceBackup = 0
  /** The last autosave written, which becomes the next backup. */
  private previous: SaveFile | undefined
  private writing: Promise<unknown> = Promise.resolve()
  /** The last failure, for a quiet notice; cleared by the next success. */
  error: string | undefined
  /** Set by `latest` when it had to pass over saves it could not load. */
  notice: string | undefined

  private readonly store: SaveStore
  private readonly capture: (slot: string, label: string) => SaveFile
  private readonly tell: (text: string) => void

  /** `tell` shows the player a line; autosaves have no other way to be heard. */
  constructor(
    store: SaveStore,
    capture: (slot: string, label: string) => SaveFile,
    tell: (text: string) => void = () => {},
  ) {
    this.store = store
    this.capture = capture
    this.tell = tell
  }

  /** Call with the seconds of play that passed; autosaves on schedule. */
  tick(seconds: number) {
    this.sinceAutosave += seconds
    this.sinceBackup += seconds
    if (this.sinceAutosave >= autosaveEvery) void this.autosave()
  }

  /**
   * Every ten minutes of play the previous autosave also goes to the backup
   * slot, so the backup is always one to eleven minutes older than `auto`.
   */
  autosave() {
    if (this.previous && this.sinceBackup >= backupEvery) {
      this.sinceBackup = 0
      void this.write({ ...this.previous, id: backupSlot, label: 'Backup' })
    }
    return this.save(autosaveSlot, 'Autosave')
  }

  /** A save asked for is one to look after, so the browser hears that, too. */
  async manual() {
    const ok = await this.save(manualSlot, 'Manual save')
    if (ok) void requestPersistentStorage()
    return ok
  }

  /** The running game as a file to keep. */
  exported() {
    const file = this.capture(manualSlot, 'Exported save')
    return { name: exportName(file), text: exportText(file) }
  }

  private save(slot: string, label: string) {
    this.sinceAutosave = 0
    const file = this.capture(slot, label)
    return this.write(file).then((ok) => {
      if (ok && slot === autosaveSlot) this.previous = file
      return ok
    })
  }

  /** Writes are queued so two never overlap. */
  private write(file: SaveFile) {
    const run = this.writing.then(async () => {
      try {
        const kept = await this.store.write(file, file.id === backupSlot ? [] : keptSlots)
        this.error = undefined
        if (kept) this.tell('A longer game was saved here. It is kept under Earlier games in the main menu.')
        return true
      } catch (error) {
        // Once, not every minute.
        if (!this.error && file.id === autosaveSlot) this.tell('Autosave failed. Export your save from the pause menu.')
        this.error = (error as Error).message
        return false
      }
    })
    this.writing = run
    return run
  }

  /**
   * The newest save that loads, or undefined. A save that is listed but
   * cannot be read, or reads but does not restore (an item this version no
   * longer knows, say), is passed over for the next one, and `notice` says so.
   * It also says when the last save failed, or storage cannot be read at all.
   * A game kept from being replaced comes last: `earlier` offers those.
   */
  async latest(): Promise<SaveFile | undefined> {
    await this.writing
    const failed = this.error && `The last save failed (${this.error.toLowerCase()}).`
    const note = (text = '') => (this.notice = [failed, text].filter(Boolean).join(' ') || undefined)
    let list
    try {
      list = await this.store.list()
    } catch {
      note('This browser does not let the game read its saves.')
      return undefined
    }
    let skipped = 0
    for (const entry of [...list.filter((e) => !isKept(e.id)), ...list.filter((e) => isKept(e.id))]) {
      const file = 'savedAt' in entry ? await this.loadable(entry.id) : undefined
      if (file) {
        note(skipped ? skippedNote(skipped, file) : '')
        return file
      }
      if (!isKept(entry.id)) skipped++
    }
    note(skipped ? skippedNote(skipped) : '')
    return undefined
  }

  /** The games kept from being replaced that were played longer than `latest`, longest first. */
  async earlier(latest: SaveFile | undefined): Promise<SaveFile[]> {
    const files = await Promise.all(keptSlots.map((id) => this.loadable(id)))
    return files
      .filter((file) => !!file)
      .filter((file) => file.id !== latest?.id && file.playSeconds > (latest?.playSeconds ?? 0))
      .sort((a, b) => b.playSeconds - a.playSeconds)
  }

  private async loadable(id: string) {
    try {
      const file = await this.store.read(id)
      if (file) restoreSave(file, registry, inventoryCapacity)
      return file
    } catch {
      return undefined
    }
  }
}

function skippedNote(skipped: number, file?: SaveFile) {
  const what = skipped === 1 ? 'One save' : `${skipped} saves`
  return file
    ? `${what} could not be loaded; Continue uses the ${file.label.toLowerCase()} instead.`
    : `${what} could not be loaded.`
}
