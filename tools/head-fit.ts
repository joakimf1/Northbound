// Lays another figure's head over the traveller's, face on face, for
// tools/hair.ts: a turn, a move and one scale, found by bringing the bare skin
// of the two faces together. Their hair comes with it.
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import { colourOf } from './garment-cut.ts'
import { piece, solid } from './garment-fit.ts'
import type { Skin } from './garment-mesh.ts'

const bare = ([r, g, b]: readonly number[]) => r! - b! > 28 && r! - g! > 14 && r! > 105
const middle = (skin: Skin, t: number) =>
  [0, 1, 2].reduce((sum, k) => sum.add(new Vector3().fromArray(skin.at, skin.index[t * 3 + k]! * 3)), new Vector3()).divideScalar(3)

/** The tip of the nose: the bare skin furthest forward in the middle. */
function nose(skin: Skin) {
  const head = skin.rest.get('Head')!, best = new Vector3(0, 0, -Infinity)
  for (let t = 0; t < skin.index.length / 3; t++) {
    const p = middle(skin, t)
    if (p.y > head.y + 0.02 && p.y < head.y + 0.13 && Math.abs(p.x - head.x) < 0.06 && p.z > best.z && bare(colourOf(skin, t))) best.copy(p)
  }
  return best
}
const face = (skin: Skin, tip: Vector3) => piece(skin, (t) => {
  const p = middle(skin, t).sub(tip)
  return p.z > -0.09 && p.y > -0.05 && p.y < 0.11 && Math.abs(p.x) < 0.085 && bare(colourOf(skin, t))
})

/** The turn, scale and move that bring `from` closest to `to`. */
function similar(from: readonly Vector3[], to: readonly Vector3[]) {
  const mean = (all: readonly Vector3[]) => all.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(all.length)
  const a = mean(from), b = mean(to), h = new Matrix3().multiplyScalar(0).elements
  let size = 0
  from.forEach((p, i) => {
    const x = p.clone().sub(a), y = to[i]!.clone().sub(b)
    size += x.lengthSq()
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) h[c * 3 + r]! += y.getComponent(r) * x.getComponent(c)
  })
  const turn = new Quaternion(), columns = [0, 1, 2].map((k) => new Vector3().fromArray(h, k * 3)), axes = [new Vector3(), new Vector3(), new Vector3()]
  const turned = new Matrix4()
  for (let step = 0; step < 60; step++) {
    turned.makeRotationFromQuaternion(turn).extractBasis(axes[0]!, axes[1]!, axes[2]!)
    const twist = new Vector3()
    let stiff = 0
    axes.forEach((axis, k) => { twist.add(axis.clone().cross(columns[k]!)); stiff += Math.abs(axis.dot(columns[k]!)) })
    const angle = twist.length() / (stiff + 1e-12)
    if (angle < 1e-7) break
    turn.premultiply(new Quaternion().setFromAxisAngle(twist.normalize(), Math.min(0.5, angle)))
  }
  const scale = axes.reduce((sum, axis, k) => sum + axis.dot(columns[k]!), 0) / size
  return new Matrix4().makeTranslation(b).multiply(turned).scale(new Vector3().setScalar(scale)).multiply(new Matrix4().makeTranslation(a.negate()))
}

/**
 * Moves figures on to `own`. `looks` is how a figure stands with its head
 * turned at rest: radians to the side and down.
 */
export function onto(own: Skin) {
  const tip = nose(own), target = solid(face(own, tip))
  return (skin: Skin, looks: readonly [side: number, down: number] = [0, 0], nosed = nose(skin)) => {
    const theirs = face(skin, nosed), from: Vector3[] = []
    for (let t = 0; t < theirs.index.length; t += 3)
      from.push([0, 1, 2].reduce((sum, k) => sum.add(theirs.at[theirs.index[t + k]!]!), new Vector3()).divideScalar(3))
    const place = new Matrix4().makeTranslation(tip).multiply(new Matrix4().makeRotationX(-looks[1])).multiply(new Matrix4().makeRotationY(-looks[0]))
      .multiply(new Matrix4().makeTranslation(nosed.clone().negate()))
    let far = 0
    for (let step = 0; step < 40; step++) {
      const pairs = from.flatMap((p) => {
        const near = target.nearest(p.clone().applyMatrix4(place), 0.05)
        return near ? [{ p, near }] : []
      }).sort((a, b) => a.near.far - b.near.far)
      // Beards, brows and frowns are not the same on both.
      const best = pairs.slice(0, Math.floor(pairs.length * 0.75))
      far = Math.sqrt(best.reduce((sum, { near }) => sum + near.far ** 2, 0) / best.length)
      place.copy(similar(best.map(({ p }) => p), best.map(({ near }) => near.at)))
    }
    const v = new Vector3(), turn = new Matrix3().getNormalMatrix(place)
    for (let i = 0; i < skin.count; i++) {
      v.fromArray(skin.at, i * 3).applyMatrix4(place).toArray(skin.at, i * 3)
      v.fromArray(skin.normal, i * 3).applyMatrix3(turn).normalize().toArray(skin.normal, i * 3)
    }
    for (const at of skin.rest.values()) at.applyMatrix4(place)
    return { skin, far, scale: place.getMaxScaleOnAxis() }
  }
}
