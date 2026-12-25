// The skin of his throat and chest inside whatever he has on, for
// tools/garment-own.ts: one smooth cloth that comes out over the ragged end of
// his own neck, where his own tunic began, and goes on down inside the clothes.
import { Triangle, Vector3 } from 'three'
import { Cloth, relax, solid } from './garment-fit.ts'

export const ramp = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Degrees either way from the front, and between two columns. */
const round = 112, every = 4
/** Rows on his neck, by how far they are above the line where it comes out, and then on his chest, by how much further out each lies. */
const above = [0.011, 0.003, -0.002, -0.009, -0.016], out = [0.008, 0.017, 0.027, 0.038, 0.05, 0.062]
/** How high on his neck that line is. */
const line = (degrees: number) => 1.514 + 0.033 * ramp(Math.abs(degrees), 30, 85)
/** How far it lies over his own skin. */
const over = 0.0014
/** Where the skin of his nape takes over, in degrees. */
export const side = 92

/** The marks of its rows, from 1 at the top on down; what has none is no part of it. */
const rows = above.length + out.length, row = (mark: number) => (mark > 0 ? rows * (1 - mark) : rows)
/** How much of the light on his own neck a place keeps. */
export const bright = (mark: number) => 1 - ramp(row(mark), 2, above.length - 1)

/** What a cloth has at the place on it that is nearest. */
export function feel(cloth: Cloth, normals: readonly Vector3[]) {
  const form = solid(cloth), face = new Triangle(), shares = new Vector3()
  return (p: Vector3, reach = 0.06) => {
    const near = form.nearest(p, reach)
    if (!near) return undefined
    const corners = [0, 1, 2].map((k) => cloth.index[near.triangle + k]!) as [number, number, number]
    face.set(...corners.map((i) => cloth.at[i]!) as [Vector3, Vector3, Vector3]).getBarycoord(near.at, shares)
    const by = shares.toArray(), normal = new Vector3(), weights = cloth.weights[0]!.map((_, j) => corners.reduce((sum, i, k) => sum + cloth.weights[i]![j]! * by[k]!, 0))
    corners.forEach((i, k) => normal.addScaledVector(normals[i]!, by[k]!))
    return { weights, normal: normal.normalize() }
  }
}

/**
 * Over his own `neck` and in under what the `shirt` covers; at the sides it
 * lies just inside the skin of his `nape`.
 */
export function bust(neck: Cloth, nape: Cloth, shirt: Cloth) {
  const forms = { neck: solid(neck), nape: solid(nape), shirt: solid(shirt) }, skin = feel(neck, neck.normals()), wool = feel(shirt, shirt.normals())
  const cloth = new Cloth(), cols = (2 * round) / every + 1, down = new Vector3(0, -1, 0)
  const places: (Vector3 | undefined)[][] = Array.from({ length: rows }, () => [])
  for (let n = 0; n < cols; n++) {
    const degrees = -round + n * every, angle = (degrees * Math.PI) / 180, way = new Vector3(Math.sin(angle), 0, Math.cos(angle)), behind = Math.abs(degrees) > side - 1
    const far = (y: number) => {
      const from = new Vector3(0, y, 0), his = forms.neck.hits(from, way, 0.1)[0], back = forms.nape.hits(from, way, 0.12)[0]
      return behind && back !== undefined ? back - 0.0003 : his
    }
    let last = 0.056
    above.forEach((d, j) => {
      const y = line(degrees) + d, r = far(y)
      if (r === undefined) return
      last = r
      places[j]![n] = way.clone().multiplyScalar(r + (behind ? 0 : d > 0 ? -over : over)).setY(y)
    })
    out.forEach((by, k) => {
      const at = way.clone().multiplyScalar(last + by).setY(line(degrees) + above.at(-1)! + 0.012)
      const [inside, back] = [forms.shirt.hits(at, down, 0.2)[0], forms.nape.hits(at, down, 0.12)[0]], share = back === undefined ? 0 : inside === undefined ? 1 : ramp(Math.abs(degrees), side - 14, side - 2)
      if (inside === undefined && back === undefined) return
      places[above.length + k]![n] = at.setY(at.y - ((inside ?? 0) * (1 - share) + ((back ?? 0) + 0.0003) * share))
    })
  }
  // Where there is nothing under a column it takes after those beside it.
  for (const row of places) {
    const there = row.flatMap((p, n) => (p ? [n] : []))
    for (let n = 0; n < cols; n++) if (!row[n]) {
      const a = there.filter((m) => m < n).at(-1), b = there.find((m) => m > n), [p, q] = [row[a ?? b!]!, row[b ?? a!]!], t = a === undefined || b === undefined ? 0 : (n - a) / (b - a)
      const angle = ((-round + n * every) * Math.PI) / 180, far = Math.hypot(p.x, p.z) * (1 - t) + Math.hypot(q.x, q.z) * t
      row[n] = new Vector3(Math.sin(angle) * far, p.y * (1 - t) + q.y * t, Math.cos(angle) * far)
    }
  }
  places.forEach((row, j) => row.forEach((at, n) => {
    const p = at!, his = skin(p), its = wool(p) ?? his, share = ramp(j, above.length - 2, above.length + 2)
    cloth.add(p, [0, 0], his && its ? his.weights.map((w, k) => w * (1 - share) + its.weights[k]! * share) : (his ?? its)!.weights, 1 - j / rows)
    if (j && n) { const v = cloth.size - 1; cloth.index.push(v - cols - 1, v - 1, v - cols, v - cols, v - 1, v) }
  }))
  const free = (i: number) => { const j = Math.floor(i / cols), n = i % cols, by = Math.abs(-round + n * every); return j < above.length - 1 || by > side - 4 || !n || n === cols - 1 ? 0 : j === rows - 1 ? 0.2 : 0.5 }
  return relax(cloth, 14, free)
}
