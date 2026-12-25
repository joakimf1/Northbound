// Browser harness for save.spec.ts. Bundled by the test, never by the game.
import { ItemRegistry } from '../src/items/definitions.ts'
import { starterItems } from '../src/items/catalog.ts'
import { Inventory } from '../src/items/inventory.ts'
import { Equipment } from '../src/items/equipment.ts'
import { WorldClock, secondsAt } from '../src/simulation/calendar.ts'
import { WorldDeltas } from '../src/save/world-deltas.ts'
import { captureSave, restoreSave, type SaveFile } from '../src/save/format.ts'

export { IndexedDbSaveStore } from '../src/save/store.ts'
export { Saver, newGame, snapshot } from '../src/save/session.ts'

const registry = new ItemRegistry(starterItems)

export function sample(id: string, savedAt: string) {
  const clock = new WorldClock({
    seconds: secondsAt({
      year: 2,
      season: 'summer',
      dayOfSeason: 4,
      hour: 15,
      minute: 30,
    }),
  })
  const inventory = new Inventory(registry, 8)
  inventory.add({ item: 'northbound:dried-fish', count: 6 })
  const deltas = new WorldDeltas()
  deltas.set('ravnhavn:tree/0042', { felled: true })
  return captureSave(
    { clock, inventory, equipment: new Equipment(registry), deltas },
    { id, label: id, playSeconds: 60, now: new Date(savedAt) },
  )
}

export function restore(file: SaveFile) {
  return restoreSave(file, registry)
}
