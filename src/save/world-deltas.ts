// Changes to the deterministic base world, keyed by stable entity ID. The
// base world regenerates identically from code and seeds; saves only hold
// what the player and simulation changed (a felled tree, an emptied chest).

/** JSON-compatible change record. `null` marks an entity as removed. */
export type DeltaValue =
  | null
  | boolean
  | number
  | string
  | DeltaValue[]
  | { [key: string]: DeltaValue }

export type DeltaData = Record<string, DeltaValue>

const ENTITY_ID = /^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9/._-]*$/

export class WorldDeltas {
  private readonly changes = new Map<string, DeltaValue>()

  static from(data: DeltaData) {
    const deltas = new WorldDeltas()
    for (const [id, value] of Object.entries(data)) deltas.set(id, value)
    return deltas
  }

  /** Records a change. The value is copied, so later edits need `set` again. */
  set(id: string, value: DeltaValue) {
    if (!ENTITY_ID.test(id)) throw new Error('Invalid entity ID: ' + id)
    checkJson(value, id)
    this.changes.set(id, structuredClone(value))
  }

  get(id: string): DeltaValue | undefined {
    const value = this.changes.get(id)
    return value === undefined ? undefined : structuredClone(value)
  }

  has(id: string) {
    return this.changes.has(id)
  }

  /** Forgets a change, so the entity reverts to its base state. */
  revert(id: string) {
    return this.changes.delete(id)
  }

  /** Entity IDs changed under a prefix, such as `ravnhavn:tree/`. */
  ids(prefix = '') {
    return [...this.changes.keys()].filter((id) => id.startsWith(prefix))
  }

  get size() {
    return this.changes.size
  }

  toData(): DeltaData {
    const data: DeltaData = {}
    for (const id of [...this.changes.keys()].sort()) {
      data[id] = structuredClone(this.changes.get(id)!)
    }
    return data
  }
}

function checkJson(value: unknown, id: string, depth = 0): void {
  if (depth > 32) throw new Error('Delta nested too deeply: ' + id)
  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'string'
  ) {
    return
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite number in ' + id)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) checkJson(item, id, depth + 1)
    return
  }
  if (
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    for (const item of Object.values(value)) checkJson(item, id, depth + 1)
    return
  }
  throw new Error('Delta values must be plain JSON: ' + id)
}
