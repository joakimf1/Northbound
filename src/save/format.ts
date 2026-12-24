// Versioned save format. Every save carries its schema version; loading runs
// migrations one version at a time until it reaches CURRENT_VERSION, then
// validates the result against the live item registry.
import {
  WorldClock,
  formatDate,
  type CalendarState,
} from '../simulation/calendar.ts'
import type { ItemRegistry } from '../items/definitions.ts'
import { Inventory, type InventoryData } from '../items/inventory.ts'
import { Equipment, type EquipmentData } from '../items/equipment.ts'
import { WorldDeltas, type DeltaData } from './world-deltas.ts'
import { Standing, type StandingData } from '../npc/standing.ts'

export const SAVE_FORMAT = 'northbound-save'
export const CURRENT_VERSION = 3

/** The character model a save was made with (room for character creation). */
export const defaultCharacter = 'meshy-traveller'

/** Version 3 contents. Add fields through a new version and a migration. */
export interface SaveData {
  calendar: CalendarState
  player: {
    inventory: InventoryData
    equipment: EquipmentData
    /** Feet position in meters and facing in radians, if known. */
    transform?: { position: [number, number, number]; facing: number }
    /** Friendship, flags and quest states (added in version 2). */
    standing: StandingData
    /** Which character model the player used (added in version 2). */
    character: { model: string }
    /** Whether the weapon was drawn (added in version 3). */
    stance: { drawn: boolean }
  }
  world: DeltaData
}

export interface SaveSummary {
  format: typeof SAVE_FORMAT
  version: number
  /** Slot ID, for example `auto` or `manual-1`. */
  id: string
  label: string
  /** ISO 8601 wall-clock time. */
  savedAt: string
  /** Real seconds played. */
  playSeconds: number
  /** Formatted in-game date for save lists. */
  gameDate: string
}

export interface SaveFile extends SaveSummary {
  data: SaveData
}

/** Upgrades data from version `n` to `n + 1`. Must not mutate its input. */
export type Migration = (data: unknown) => unknown

// Register migrations here when SaveData changes, keyed by the old version.
export const migrations: Readonly<Record<number, Migration>> = {
  // 1 → 2: residents' standing and the character model.
  1: (data) => {
    const old = data as { player?: Record<string, unknown> }
    return {
      ...(old as object),
      player: {
        ...old.player,
        standing: { friendship: {}, flags: [], quests: {} },
        character: { model: defaultCharacter },
      },
    }
  },
  // 2 → 3: whether the weapon is drawn.
  2: (data) => {
    const old = data as { player?: Record<string, unknown> }
    return {
      ...(old as object),
      player: { ...old.player, stance: { drawn: false } },
    }
  },
}

export class SaveError extends Error {}

export interface LiveState {
  clock: WorldClock
  inventory: Inventory
  equipment: Equipment
  deltas: WorldDeltas
  /** Defaults to nobody known. */
  standing?: Standing
  /** Defaults to the traveller. */
  character?: string
  /** Defaults to sheathed. */
  drawn?: boolean
  transform?: SaveData['player']['transform']
}

/** What `restoreSave` returns: everything filled in. */
export type RestoredState = Required<Omit<LiveState, 'transform'>> &
  Pick<LiveState, 'transform'>

/** Builds a save file from live state. */
export function captureSave(
  state: LiveState,
  meta: { id: string; label: string; playSeconds: number; now?: Date },
): SaveFile {
  return {
    format: SAVE_FORMAT,
    version: CURRENT_VERSION,
    id: meta.id,
    label: meta.label,
    savedAt: (meta.now ?? new Date()).toISOString(),
    playSeconds: meta.playSeconds,
    gameDate: formatDate(state.clock.date),
    data: {
      calendar: state.clock.snapshot(),
      player: {
        inventory: state.inventory.toData(),
        equipment: state.equipment.toData(),
        standing: (state.standing ?? new Standing()).toJSON(),
        character: { model: state.character ?? defaultCharacter },
        stance: { drawn: state.drawn ?? false },
        ...(state.transform && { transform: structuredClone(state.transform) }),
      },
      world: state.deltas.toData(),
    },
  }
}

/**
 * Rebuilds live state from a migrated, validated save file. `slots` is the
 * size of this game's bag: one saved with another size is packed over.
 */
export function restoreSave(
  file: SaveFile,
  registry: ItemRegistry,
  slots?: number,
): RestoredState {
  const { data } = file
  try {
    const bag = Inventory.from(registry, data.player.inventory)
    return {
      clock: new WorldClock(data.calendar),
      inventory: slots === undefined || slots === bag.capacity ? bag : packed(bag, slots),
      equipment: Equipment.from(registry, data.player.equipment),
      deltas: WorldDeltas.from(data.world),
      standing: Standing.from(data.player.standing),
      character: data.player.character.model,
      drawn: data.player.stance.drawn,
      ...(data.player.transform && { transform: data.player.transform }),
    }
  } catch (cause) {
    throw new SaveError('Save contents are invalid', { cause })
  }
}

/** The same things in a bag of `slots`, each where it was if there is such a place. */
function packed(bag: Inventory, slots: number) {
  const other = new Inventory(bag.registry, slots), rest = []
  for (const { index, stack } of bag.entries())
    if (index >= slots || !other.placeAt(index, stack)) rest.push(stack)
  for (const stack of rest)
    if (!other.addAll(stack)) throw new Error('More than the bag holds')
  return other
}

/**
 * Accepts any stored or imported value, migrates it to the current version
 * and checks its structure. Item and delta checks happen in `restoreSave`.
 */
export function parseSave(
  input: unknown,
  available: Readonly<Record<number, Migration>> = migrations,
  current = CURRENT_VERSION,
): SaveFile {
  if (!isObject(input) || input.format !== SAVE_FORMAT) {
    throw new SaveError('Not a Northbound save')
  }
  let version = input.version
  if (!Number.isInteger(version) || (version as number) < 1) {
    throw new SaveError('Save has no valid version')
  }
  if ((version as number) > current) {
    throw new SaveError(
      `Save version ${version} is newer than this game (${current})`,
    )
  }
  let data: unknown = structuredClone(input.data)
  while ((version as number) < current) {
    const migrate = available[version as number]
    if (!migrate) throw new SaveError('No migration from version ' + version)
    data = migrate(data)
    version = (version as number) + 1
  }
  const file = { ...structuredClone(input), version, data } as SaveFile
  checkStructure(file)
  return file
}

export function encodeSave(file: SaveFile) {
  return JSON.stringify(file)
}

export function decodeSave(
  text: string,
  available: Readonly<Record<number, Migration>> = migrations,
  current = CURRENT_VERSION,
) {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    throw new SaveError('Save file is not valid JSON', { cause })
  }
  return parseSave(value, available, current)
}

export function summaryOf(file: SaveFile): SaveSummary {
  const { data: _data, ...summary } = file
  return summary
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function checkStructure(file: SaveFile) {
  const fail = (what: string) => {
    throw new SaveError('Save is missing or has invalid ' + what)
  }
  if (typeof file.id !== 'string' || !file.id) fail('id')
  if (typeof file.label !== 'string') fail('label')
  if (
    typeof file.savedAt !== 'string' ||
    Number.isNaN(Date.parse(file.savedAt))
  ) {
    fail('savedAt')
  }
  if (!(file.playSeconds >= 0)) fail('playSeconds')
  if (typeof file.gameDate !== 'string') fail('gameDate')
  const data = file.data as unknown
  if (!isObject(data)) return fail('data')
  const calendar = data.calendar
  if (
    !isObject(calendar) ||
    !Number.isFinite(calendar.seconds) ||
    !Number.isFinite(calendar.timeScale)
  ) {
    fail('calendar')
  }
  const player = data.player
  if (!isObject(player)) return fail('player')
  if (!isObject(player.inventory) || !Array.isArray(player.inventory.slots)) {
    fail('inventory')
  }
  if (!isObject(player.equipment)) fail('equipment')
  if (!isObject(player.standing)) fail('standing')
  if (
    !isObject(player.character) ||
    typeof player.character.model !== 'string'
  ) {
    fail('character')
  }
  if (!isObject(player.stance) || typeof player.stance.drawn !== 'boolean')
    fail('stance')
  if (player.transform !== undefined) {
    const t = player.transform
    if (
      !isObject(t) ||
      !Array.isArray(t.position) ||
      t.position.length !== 3 ||
      !t.position.every(Number.isFinite) ||
      !Number.isFinite(t.facing)
    ) {
      fail('transform')
    }
  }
  if (!isObject(data.world)) fail('world')
}
