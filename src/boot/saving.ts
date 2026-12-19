// Saving the running game and putting a save back, in the order the boats
// need. main.ts gives the live boats and views; tests give fakes.

import type { SaveFile } from '../save/format.ts'
import { load, snapshot, type GameState } from '../save/session.ts'
import { IndexedDbSaveStore, MemorySaveStore, type SaveStore } from '../save/store.ts'
import type { DeltaValue } from '../save/world-deltas.ts'
import { landing as skiffLanding, skiffId } from '../seafaring/fishing.ts'
import { sailingBoatId } from '../seafaring/sailing-trip.ts'
import { deck } from '../world/course.ts'

type Landing = { x: number; y: number; z: number }

export interface Boats {
  trip: { readonly aboard: boolean; save(): void; restore(data: DeltaValue | undefined): void }
  sailing: {
    readonly aboard: boolean
    readonly sail: boolean
    readonly landing: Landing
    save(): void
    restore(data: DeltaValue | undefined): void
  }
  ferry: { readonly aboard: boolean; readonly landing: Landing; save(): void; restore(): void }
}

const aboardAny = ({ trip, sailing, ferry }: Boats) => sailing.aboard || trip.aboard || ferry.aboard

/** IndexedDB where the browser has it, else memory. */
export function saveStore(): SaveStore {
  return typeof indexedDB === 'undefined' ? new MemorySaveStore() : new IndexedDbSaveStore()
}

/**
 * The running game as a save. Aboard, the traveller is saved standing on the
 * landing the boat left from (15 mm up, as on deck); ashore, where they are.
 */
export function captureGame(
  game: GameState,
  boats: Boats,
  pose: { x: number; y: number; z: number; yaw: number },
  drawn: boolean,
  slot: string,
  label: string,
): SaveFile {
  game.drawn = drawn
  boats.trip.save()
  boats.sailing.save()
  boats.ferry.save()
  const shore = boats.ferry.aboard
    ? boats.ferry.landing
    : boats.sailing.aboard
      ? boats.sailing.landing
      : { ...skiffLanding, y: deck }
  return snapshot(
    game,
    aboardAny(boats)
      ? { position: [shore.x, shore.y + 0.015, shore.z], facing: 0 }
      : { position: [pose.x, pose.y, pose.z], facing: pose.yaw },
    slot,
    label,
  )
}

export interface RestoreParts extends Boats {
  /** A fresh start at the trail, before any boat is restored. */
  fresh(): void
  /** The sailing boat's view; `raised` shows its sail up. */
  sailingBoat: { reset(raised?: boolean): void }
  skiff: { reset(aboard?: boolean): void }
  /** Whether the main hand holds something that can be drawn or carried. */
  canDraw(): boolean
  draw(): void
}

/**
 * Loads `file` into `game` and restores the boats: the sailing boat first,
 * the ferry only when not sailing, the skiff only when on neither. A blade
 * saved drawn is drawn again ashore. Returns where to put the traveller
 * ashore (`y` is the ground, 15 mm below the saved position), if the save
 * holds a place. Throws, changing nothing, if the save cannot be loaded.
 */
export function restoreGame(game: GameState, file: SaveFile, parts: RestoreParts) {
  const at = load(game, file)
  parts.fresh()
  parts.sailing.restore(game.deltas.get(sailingBoatId))
  if (!parts.sailing.aboard) parts.ferry.restore()
  if (!aboardAny(parts)) parts.trip.restore(game.deltas.get(skiffId))
  parts.sailingBoat.reset(!parts.sailing.aboard || parts.sailing.sail)
  parts.skiff.reset(parts.trip.aboard)
  if (!aboardAny(parts) && game.drawn && parts.canDraw()) parts.draw()
  if (!at) return undefined
  const [x, y, z] = at.position
  return { x, y: y - 0.015, z, facing: at.facing }
}
