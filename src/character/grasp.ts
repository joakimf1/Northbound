// What a figure's hands close round. Whatever hangs in a hand is held by its
// handle, measured from the model itself, and the left hand joins in on a haft
// that the right one holds. An oar, a rope or the handle of a basket hangs in
// no hand: whoever puts the hand there tells so with `take`. The fingers come
// last in a frame, when arms and things are where they should be.
import { MathUtils, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three'
import { asideAt, handOf, slantOf, type Shaft, type Side } from './fingers.ts'

/** What of a thing the fingers go round, in its own frame, in metres. */
export type Handle = Readonly<Shaft>

const p = new Vector3(), a = new Vector3(), b = new Vector3(), q = new Quaternion(), m = new Matrix4()
/** Where a haft is cut to see how thick it is, and how far from its axis anything else begins. */
const cuts = [-0.031, -0.011, 0.013, 0.033] as const, other = 0.045
/** The thickness of a haft that cannot be measured. */
const usual = 0.016

/** The haft of a model that lies along its own y through the origin, as every weapon's does. */
function measured(model: Object3D): Handle {
  model.updateWorldMatrix(true, true)
  const inside = new Matrix4().copy(model.matrixWorld).invert()
  const least = cuts.map(() => [0, 0] as [number, number]), most = cuts.map(() => [0, 0] as [number, number])
  model.traverse((node) => {
    const { geometry } = node as Mesh, spots = geometry?.getAttribute('position')
    if (!spots) return
    m.multiplyMatrices(inside, node.matrixWorld)
    const index = geometry.index, count = index?.count ?? spots.count
    const place = (i: number, out: Vector3) => out.fromBufferAttribute(spots, index ? index.getX(i) : i).applyMatrix4(m)
    for (let i = 0; i < count; i++) {
      place(i, a), place(i % 3 === 2 ? i - 2 : i + 1, b)
      cuts.forEach((y, k) => {
        if ((a.y - y) * (b.y - y) >= 0) return
        p.lerpVectors(a, b, (y - a.y) / (b.y - a.y))
        if (Math.hypot(p.x, p.z) > other) return
        for (const [n, v] of [p.x, p.z].entries()) least[k]![n] = Math.min(least[k]![n]!, v), most[k]![n] = Math.max(most[k]![n]!, v)
      })
    }
  })
  const wide = cuts.flatMap((_, k) => (most[k]![0] ? [(most[k]![0]! - least[k]![0]! + most[k]![1]! - least[k]![1]!) / 4] : []))
  return { at: new Vector3(), along: new Vector3(0, 1, 0), radius: wide.length ? wide.reduce((s, r) => s + r) / wide.length : usual }
}

const handles = new WeakMap<Object3D, Handle>()
/** The handle of a model: what `userData.handle` tells, or its haft at the origin. */
export function handleOf(model: Object3D): Handle {
  let handle = handles.get(model)
  if (!handle) {
    const told = model.userData.handle as { at: number[]; along: number[]; radius: number } | undefined
    handle = told ? { at: new Vector3().fromArray(told.at), along: new Vector3().fromArray(told.along), radius: told.radius } : measured(model)
    handles.set(model, handle)
  }
  return handle
}

/** The fist of a hand that is modelled closed. */
const stiff = new Vector3(0, 0.102, -0.035)
/** Where the axis of a haft of this radius lies in a closed hand, in metres in the frame of its bone, when it slants so much toward the fingers. */
export function fistOf(bone: Object3D, radius = usual, out = new Vector3(), slant = 0) {
  return handOf(bone)?.fist(radius, out, slant) ?? out.copy(stiff)
}
/** How far from the middle of the fist a haft stays in its place when it slants (`sink` in fingers.ts). */
export function asideOf(bone: Object3D) {
  const hand = handOf(bone)
  return hand ? asideAt(hand.build) : 0
}

const runs = new Vector3()
/** Where a model that is turned `turn` in the hand has its origin, with its handle in the fist: in metres. */
export function seatIn(bone: Object3D, model: Object3D, turn: Quaternion, out = new Vector3()) {
  const { at, along, radius } = handleOf(model), hand = handOf(bone)
  const slant = hand ? slantOf(hand.build.side, runs.copy(along).applyQuaternion(turn)) : 0
  return fistOf(bone, radius, out, slant).sub(p.copy(at).applyQuaternion(turn))
}
/** Puts a model in the fist of the hand it hangs in, as it is turned there now. */
export function reseat(model: Object3D) {
  const bone = model.parent!
  seatIn(bone, model, model.quaternion, model.position).divideScalar(bone.getWorldScale(b).x)
}

const haftIn = new Vector3(), aheadIn = new Vector3(), side = new Vector3()
/** So far a haft tips from square across the palm, toward the fingers and away from them, in radians. */
export const tips = { least: -0.35, most: 0.72 } as const
/**
 * How a hand lies round a haft that runs along `thumb`, the way its thumb is,
 * at the end of a forearm along `fore`: the haft slants across the palm as
 * the forearm comes to it, and the wrist gives only what is left. Returns how
 * much it slants.
 */
export function round(which: Side, thumb: Vector3, fore: Vector3, out: Quaternion, { least, most }: { least: number; most: number } = tips) {
  const slant = MathUtils.clamp(Math.asin(MathUtils.clamp(thumb.dot(fore), -1, 1)), least, most)
  const way = which === 'Right' ? -1 : 1, c = Math.cos(slant), s = Math.sin(slant)
  haftIn.set(way * c, s, 0), aheadIn.set(-way * s, c, 0)
  q.setFromRotationMatrix(m.makeBasis(haftIn, aheadIn, side.crossVectors(haftIn, aheadIn))).invert()
  a.copy(fore).addScaledVector(thumb, -fore.dot(thumb)).normalize()
  out.setFromRotationMatrix(m.makeBasis(thumb, a, side.crossVectors(thumb, a))).multiply(q)
  return slant
}

/** What hangs in a hand. */
const heldIn = (bone: Object3D) => bone.children.find((node) => node.visible && !(node as { isBone?: boolean }).isBone)
/** How much a hand closes or opens in a second. */
const quick = 11
/** Metres that something may lie beside the middle of the fist. */
const astray = 0.012

export type Grasp = ReturnType<typeof both>
const known = new WeakMap<Object3D, Grasp>()
/**
 * The hands of the figure `root`, the same ones for all who ask. One of them
 * moves the fingers, last in the frame; the others only tell what is held.
 */
export function grasp(root: Object3D): Grasp {
  const bones = (['Right', 'Left'] as const).map((which) => root.getObjectByName(`mixamorig${which}Hand`))
  const [right] = bones
  const hands = (right && known.get(right)) ?? both(bones)
  if (right) known.set(right, hands)
  return hands
}
/** A skeleton that ends at the wrist has no hands that move. */
function both(bones: readonly (Object3D | undefined)[]) {
  const hands = bones.flatMap((bone, i) => {
    const hand = bone && handOf(bone), which: Side = i ? 'Left' : 'Right'
    const shaft: Shaft = { at: new Vector3(), along: new Vector3(1, 0, 0), radius: usual }
    return hand ? [{ which, bone: bone!, hand, shaft, string: false, weight: 0, told: -1 }] : []
  })
  const [right] = hands
  /** Puts a haft that runs through `at` along `along` in the world into the frame of a hand. */
  function into({ bone, shaft }: (typeof hands)[number], at: Vector3, along: Vector3, radius: number) {
    m.copy(bone.matrixWorld).invert()
    shaft.along.copy(along).transformDirection(m)
    shaft.at.copy(at).applyMatrix4(m).multiplyScalar(bone.getWorldScale(p).x)
    shaft.radius = radius
  }
  return {
    /**
     * A hand goes round something that does not hang in it: a haft that runs
     * through `at` along `along` in the world. While the hand is still on its
     * way there it closes as it will when it arrives.
     */
    take(which: Side, at: Vector3, along: Vector3, radius: number, weight = 1) {
      const one = hands.find((h) => h.which === which)
      if (!one) return
      one.bone.updateWorldMatrix(true, false)
      into(one, at, along, radius)
      const { shaft, hand } = one, far = hand.fist(radius, b, slantOf(hand.build.side, shaft.along))
      shaft.at.addScaledVector(shaft.along, -a.copy(shaft.at).sub(far).dot(shaft.along)).sub(far).clampLength(0, astray).add(far)
      one.told = weight
      one.string = false
    },
    /** A hand takes the string of a bow, or lets it go. */
    hook(which: Side, weight: number) {
      const one = hands.find((h) => h.which === which)
      if (one) one.told = weight, one.string = true
    },
    /** `dt` seconds later. Without it the hands are at once as they should be. */
    update(dt = Infinity) {
      for (const one of hands) {
        const { bone, hand, shaft } = one
        let want = Math.max(0, one.told)
        const held = heldIn(bone)
        if (held) {
          one.string = false
          const { at, along, radius } = handleOf(held), size = bone.getWorldScale(p).x
          shaft.at.copy(at).multiplyScalar(held.scale.x * size).applyQuaternion(held.quaternion).add(a.copy(held.position).multiplyScalar(size))
          shaft.along.copy(along).applyQuaternion(held.quaternion)
          shaft.radius = radius
          want = 1
        } else if (one.told < 0 && one !== right) {
          // The haft in the other hand, when this one is on it.
          const haft = right && heldIn(right.bone)
          if (haft?.userData.twoHanded) {
            bone.updateWorldMatrix(true, false), haft.updateWorldMatrix(true, false)
            const { at, along, radius } = handleOf(haft)
            into(one, a.copy(at).applyMatrix4(haft.matrixWorld), p.copy(along).transformDirection(haft.matrixWorld), radius)
            const far = hand.fist(radius, b, slantOf(hand.build.side, shaft.along))
            shaft.at.addScaledVector(shaft.along, side.copy(far).sub(shaft.at).dot(shaft.along))
            want = 1 - MathUtils.smoothstep(shaft.at.distanceTo(far), 0.02, 0.06)
          }
        }
        const most = dt * quick
        one.weight += MathUtils.clamp(want - one.weight, -most, most)
        if (one.string) hand.hook(one.weight)
        else hand.hold(shaft, one.weight)
        one.told = -1
      }
    },
  }
}
