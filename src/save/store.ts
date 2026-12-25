// Where saves live. IndexedDB in browsers; an in-memory store for tests and
// for browsers that refuse storage (some private modes).
import {
  CURRENT_VERSION,
  encodeSave,
  parseSave,
  summaryOf,
  SaveError,
  type SaveFile,
  type SaveSummary,
} from './format.ts'

export type SaveListing = SaveSummary | { id: string; error: string }

export interface SaveStore {
  /** Newest first. Unreadable entries are listed with `error` set. */
  list(): Promise<SaveListing[]>
  /** Migrated and structurally checked; throws SaveError otherwise. */
  read(id: string): Promise<SaveFile | undefined>
  /**
   * Replaces the save in the file's slot. With `keep`, a save there that the
   * new one did not grow from (see `outlived`) first moves to one of those
   * slots, in the same step: either both writes happen or neither. Resolves
   * to whether one moved.
   */
  write(file: SaveFile, keep?: readonly string[]): Promise<boolean>
  remove(id: string): Promise<void>
}

/** Seconds of play from which a replaced game is worth keeping (PROPOSED). */
export const worthKeeping = 5 * 60

type Row = Record<string, unknown> & { id: string }
const played = (row: Row) => (typeof row.playSeconds === 'number' && row.playSeconds >= 0 ? row.playSeconds : 0)
const newer = (row: Row) => typeof row.version === 'number' && row.version > CURRENT_VERSION

/**
 * The save that `next` would wipe out although it is not that game's own past,
 * moved to the slot in `keep` where it does the least harm. A game only ever
 * gains play time, so a save with more of it than `next` belongs to another
 * tab, or to a game the player has since started over. A save from a newer
 * version of the game is never this one's past.
 */
export function outlived(rows: readonly Row[], next: SaveFile, keep: readonly string[]): Row | undefined {
  const old = rows.find((row) => row.id === next.id)
  if (!old || !(newer(old) || (played(old) > next.playSeconds && played(old) >= worthKeeping))) return undefined
  const at = (id: string) => rows.find((row) => row.id === id)
  // The same save, kept already: its game was replaced twice.
  if (keep.map(at).some((row) => row && row.savedAt === old.savedAt && played(row) === played(old))) return undefined
  const room = keep.find((id) => !at(id)) ??
    [...keep].filter((id) => newer(old) || !newer(at(id)!)).sort((a, b) => played(at(a)!) - played(at(b)!))[0]
  return room === undefined ? undefined : { ...old, id: room }
}

function sortNewest(items: SaveListing[]) {
  const time = (item: SaveListing) => ('savedAt' in item ? item.savedAt : '')
  return items.sort((a, b) => time(b).localeCompare(time(a)))
}

function summarize(raw: unknown, id: string): SaveListing {
  try {
    return summaryOf(parseSave(raw))
  } catch (error) {
    return { id, error: (error as Error).message }
  }
}

export class MemorySaveStore implements SaveStore {
  private readonly saves = new Map<string, string>()

  async list() {
    return sortNewest(
      [...this.saves].map(([id, text]) => summarize(JSON.parse(text), id)),
    )
  }

  async read(id: string) {
    const text = this.saves.get(id)
    return text === undefined ? undefined : parseSave(JSON.parse(text))
  }

  async write(file: SaveFile, keep: readonly string[] = []) {
    const text = encodeSave(parseSave(file))
    const moved = keep.length ? outlived([...this.saves.values()].map((t) => JSON.parse(t)), file, keep) : undefined
    if (moved) this.saves.set(moved.id, JSON.stringify(moved))
    this.saves.set(file.id, text)
    return !!moved
  }

  async remove(id: string) {
    this.saves.delete(id)
  }
}

const STORE = 'saves'

export class IndexedDbSaveStore implements SaveStore {
  private database?: Promise<IDBDatabase>
  private readonly name: string
  private readonly factory: IDBFactory

  constructor(name = 'northbound', factory: IDBFactory = indexedDB) {
    this.name = name
    this.factory = factory
  }

  async list() {
    const rows = await this.request<unknown[]>('readonly', (store) =>
      store.getAll(),
    )
    return sortNewest(
      rows.map((row) =>
        summarize(row, String((row as { id?: unknown })?.id ?? '?')),
      ),
    )
  }

  async read(id: string) {
    const row = await this.request<unknown>('readonly', (store) =>
      store.get(id),
    )
    return row === undefined ? undefined : parseSave(row)
  }

  async write(file: SaveFile, keep: readonly string[] = []) {
    // Validate and strip non-JSON values before they reach the database.
    const row = JSON.parse(encodeSave(parseSave(file)))
    let moved: Row | undefined
    await this.request('readwrite', (store) => {
      if (keep.length) {
        // Asked for ahead of the write, so it sees what the write replaces.
        // The write does not wait for the answer: the page may be closing.
        const before = store.getAll()
        before.onsuccess = () => {
          moved = outlived(before.result, file, keep)
          if (moved) store.put(moved)
        }
      }
      return store.put(row)
    })
    return !!moved
  }

  async remove(id: string) {
    await this.request('readwrite', (store) => store.delete(id))
  }

  close() {
    void this.database?.then((db) => db.close())
    this.database = undefined
  }

  private open() {
    this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = this.factory.open(this.name, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE, { keyPath: 'id' })
      }
      request.onsuccess = () => {
        const db = request.result
        // Another tab upgrading the schema closes this connection cleanly.
        db.onversionchange = () => {
          db.close()
          this.database = undefined
        }
        // The browser may drop the connection by itself (iOS does so to pages
        // in the background): the next request opens a new one.
        db.onclose = () => (this.database = undefined)
        resolve(db)
      }
      request.onerror = () =>
        reject(
          new SaveError('Cannot open save storage', { cause: request.error }),
        )
      request.onblocked = () =>
        reject(new SaveError('Save storage is blocked by another tab'))
    })
    this.database.catch(() => {
      this.database = undefined
    })
    return this.database
  }

  private async request<T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => IDBRequest,
  ) {
    const begin = (db: IDBDatabase) => db.transaction(STORE, mode, { durability: 'strict' })
    let transaction: IDBTransaction
    try {
      transaction = begin(await this.open())
    } catch (error) {
      // A connection can also be lost without a word.
      if ((error as Error).name !== 'InvalidStateError') throw error
      this.database = undefined
      transaction = begin(await this.open())
    }
    return new Promise<T>((resolve, reject) => {
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result as T)
      // The abort follows any error, and by then says what caused it.
      transaction.onabort = () => {
        const cause = transaction.error ?? request.error
        reject(new SaveError(cause?.name === 'QuotaExceededError' ? 'Save storage is full' : 'Save storage failed', { cause }))
      }
    })
  }
}

/** Asks the browser not to evict saves under storage pressure. */
export async function requestPersistentStorage() {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
