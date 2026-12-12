// Where saves live. IndexedDB in browsers; an in-memory store for tests and
// for browsers that refuse storage (some private modes).
import {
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
  write(file: SaveFile): Promise<void>
  remove(id: string): Promise<void>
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

  async write(file: SaveFile) {
    this.saves.set(file.id, encodeSave(parseSave(file)))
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

  async write(file: SaveFile) {
    // Validate and strip non-JSON values before they reach the database.
    const row = JSON.parse(encodeSave(parseSave(file)))
    await this.request('readwrite', (store) => store.put(row))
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
    const db = await this.open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode, { durability: 'strict' })
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result as T)
      transaction.onerror = transaction.onabort = () =>
        reject(
          new SaveError('Save storage failed', {
            cause: transaction.error ?? request.error,
          }),
        )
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
