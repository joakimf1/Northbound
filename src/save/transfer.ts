// Saves as files the player keeps: export the running game from the pause
// menu, import one from the main menu. An imported file is migrated and
// checked against the item registry before anything is replaced.
import { inventoryCapacity, registry } from '../items/kit.ts'
import { SaveError, decodeSave, restoreSave, type SaveFile } from './format.ts'

/** Larger than any real save by far; refuse before parsing. */
export const importLimit = 4 * 1024 * 1024

/** For example `northbound-day-4-of-summer-year-2-15-30.json`. */
export function exportName(file: SaveFile) {
  const date = file.gameDate.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `northbound-${date || 'save'}.json`
}

/** Indented, so a curious player can read it. */
export const exportText = (file: SaveFile) => JSON.stringify(file, null, 2) + '\n'

/**
 * Reads an exported file into a save for `slot`, dated `now`. Throws a
 * SaveError with a message fit for the menu when the file is not a save,
 * comes from a newer game, or holds items this game does not know.
 */
export function importSave(text: string, slot: string, now = new Date()): SaveFile {
  if (text.length > importLimit) throw new SaveError('That file is too large to be a save')
  const file = decodeSave(text)
  try {
    restoreSave(file, registry, inventoryCapacity)
  } catch {
    throw new SaveError('That save holds things this game does not know')
  }
  return { ...file, id: slot, label: 'Imported save', savedAt: now.toISOString() }
}
