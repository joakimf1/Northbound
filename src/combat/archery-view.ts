// What the archer sees and handles: the bow in the left hand, the nocked arrow,
// arrows in flight and stuck where they struck, the straw target on the range
// and its prompt to collect arrows, and the aiming mark. The rules live in
// archery.ts; this file only draws them and asks the motor what an arrow hits.
import * as T from 'three'
import { workingBow } from './bow-flex.ts'
import { grasp } from '../character/quiver.ts'
import { smoothStep } from '../character/traversal.ts'
import { Models } from '../assets/models.ts'
import {
  crossFace,
  fly,
  launch,
  score,
  type Flight,
  type Hit,
  type TargetFace,
  type Vec,
} from './archery.ts'
import { archeryRange } from '../world/routes.ts'

const models = new Models(
  new Map([
    [
      'bow',
      {
        url: '/assets/items/bow.glb',
        metersPerUnit: 1,
        attribution: 'Northbound, made in Blender by tools/bow_model.py',
      },
    ],
    [
      'archery-target',
      {
        url: '/assets/props/archery-target.glb',
        metersPerUnit: 1,
        attribution: 'Northbound, made in Blender by tools/bow_model.py',
      },
    ],
  ]),
)

/** Tip of the arrow from its nock along +Y, and how deep it sinks in. */
const arrowLength = 0.78
const sink = 0.08
/** Arrows stuck elsewhere than the target vanish after this many seconds. */
const linger = 45

interface Stuck {
  node: T.Object3D
  age: number
  inTarget: boolean
  /** An arrow of the other archer in a contest: not the player's to pick up. */
  theirs?: boolean
}
interface Flying {
  node: T.Object3D
  flight: Flight
  id: number
}

/** What an arrow struck; `arrow` is the number `loose` gave it. */
export type Shot = { arrow: number } & (
  | { kind: 'target'; score: number }
  | { kind: 'resident' | 'animal'; id: string }
  | { kind: 'scenery' }
  /** Flew on without hitting anything. */
  | { kind: 'lost' }
)

export async function loadArchery(
  scene: T.Scene,
  height: (x: number, z: number) => number,
  onCollect: () => void,
) {
  const [{ root: kit }, { root: target }] = await Promise.all([
    models.instantiate('bow'),
    models.instantiate('archery-target'),
  ])
  const source = {
    bow: kit.getObjectByName('hunting-bow')!,
    arrow: kit.getObjectByName('arrow')!,
  }
  const prepare = (node: T.Object3D) => {
    const copy = node.clone()
    copy.position.set(0, 0, 0)
    copy.quaternion.identity()
    copy.traverse((n) => {
      n.castShadow = true
      ;(n as T.Mesh).frustumCulled = false
    })
    return copy
  }
  // The target faces the shooting mark (its painted face is the model's +Z).
  const { x, z } = archeryRange.target
  const ground = height(x, z)
  target.position.set(x, ground, z)
  const toMark = Math.atan2(archeryRange.mark.x - x, archeryRange.mark.z - z)
  target.rotation.y = toMark
  target.traverse((n) => {
    n.castShadow = n.receiveShadow = true
  })
  scene.add(target)
  const normal = { x: Math.sin(toMark), y: 0, z: Math.cos(toMark) }
  const face: TargetFace = {
    centre: {
      x: x + normal.x * (archeryRange.depth / 2),
      y: ground + archeryRange.centre,
      z: z + normal.z * (archeryRange.depth / 2),
    },
    normal,
    radius: archeryRange.radius,
  }

  const handBow = prepare(source.bow)
  const bend = workingBow(handBow)
  const nocked = prepare(source.arrow)
  handBow.visible = nocked.visible = false
  scene.add(handBow, nocked)
  const flying: Flying[] = []
  const stuck: Stuck[] = []
  let arrows = 0
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3(),
    side = new T.Vector3(),
    basis = new T.Matrix4()

  /** Points an arrow node (nock at origin, tip along +Y) from `nock` toward `direction`. */
  function orient(node: T.Object3D, nock: Vec, direction: T.Vector3) {
    node.position.set(nock.x, nock.y, nock.z)
    node.quaternion.setFromUnitVectors(up, direction)
  }

  const mark = document.createElement('div')
  mark.id = 'aim-mark'
  mark.hidden = true
  document.body.append(mark)
  const hint = document.createElement('div')
  hint.id = 'range-hint'
  hint.hidden = true
  document.body.append(hint)
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'KeyF' || event.repeat || hint.hidden) return
      event.preventDefault()
      event.stopImmediatePropagation()
      onCollect()
    },
    { capture: true },
  )

  return {
    face,
    /** Hand bow and nocked arrow, placed after the archer's pose is solved. */
    pose(
      inHand: number,
      bowHand: T.Vector3,
      stringHand: T.Vector3,
      aim: T.Vector3,
      showArrow: boolean,
      phase = 1,
      draw = 0,
    ) {
      handBow.visible = inHand > 0.5
      nocked.visible = inHand > 0 && showArrow
      if (!handBow.visible && !nocked.visible) return
      // The bow stands upright, a little canted, string toward the archer.
      dir.copy(aim).setY(0).normalize()
      side.crossVectors(up, dir).normalize()
      const tilt = new T.Vector3()
        .copy(up)
        .addScaledVector(side, -0.18)
        .normalize()
      const back = new T.Vector3().copy(dir).negate()
      basis.makeBasis(new T.Vector3().crossVectors(tilt, back), tilt, back)
      handBow.quaternion.setFromRotationMatrix(basis)
      handBow.position.copy(bowHand).addScaledVector(back, .1)
      bend(draw, stringHand, phase === 1 && inHand === 1)
      if (nocked.visible) {
        dir.subVectors(bowHand, stringHand)
        if (dir.lengthSq() < 1e-4) dir.copy(aim)
        if (phase < 1) {
          const transfer = smoothStep((phase - grasp) / (1 - grasp))
          dir.normalize().multiplyScalar(transfer).addScaledVector(up, transfer - 1)
          dir.addScaledVector(side, -.55 * Math.sin(Math.PI * transfer))
        }
        orient(nocked, stringHand, dir.normalize())
      }
    },
    /**
     * Looses an arrow from `from` toward `toward` with a draw of `power`.
     * Returns its number, which comes back with what it strikes.
     */
    loose(from: Vec, toward: Vec, power: number) {
      const node = prepare(source.arrow)
      scene.add(node)
      const flight = launch(
        from,
        { x: toward.x - from.x, y: toward.y - from.y, z: toward.z - from.z },
        power,
      )
      flying.push({ node, flight, id: ++arrows })
      return arrows
    },
    /**
     * An arrow another archer put in the face, `share` of the radius from the
     * centre (0 to 1) at a given angle.
     */
    stick(share: number, angle: number) {
      const node = prepare(source.arrow)
      scene.add(node)
      const reach = share * face.radius
      // The face's own axes: right along the plane, up.
      const rx = normal.z,
        rz = -normal.x
      const at = {
        x: face.centre.x + rx * Math.cos(angle) * reach,
        y: face.centre.y + Math.sin(angle) * reach,
        z: face.centre.z + rz * Math.cos(angle) * reach,
      }
      dir.set(-normal.x, 0.02, -normal.z).normalize()
      const tip = arrowLength - sink
      orient(
        node,
        { x: at.x - dir.x * tip, y: at.y - dir.y * tip, z: at.z - dir.z * tip },
        dir,
      )
      stuck.push({ node, age: 0, inTarget: true, theirs: true })
    },
    /**
     * Moves arrows on. `cast` tests scenery and residents; the target face is
     * tested here, where there is one (`range`). Returns what each arrow that
     * came to rest struck.
     */
    update(
      dt: number,
      cast: (
        from: Vec,
        to: Vec,
      ) => { fraction: number; resident?: string; animal?: string } | undefined,
      range = true,
    ): Shot[] {
      const shots: Shot[] = []
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i]!
        let off = 0
        const hit = fly(f.flight, dt, (a, b): Hit | undefined => {
          const onFace = range && crossFace(face, a, b)
          const other = cast(a, b)
          if (onFace && (!other || onFace.fraction <= other.fraction)) {
            off = onFace.off
            return { fraction: onFace.fraction, kind: 'target' }
          }
          if (other?.animal)
            return { fraction: other.fraction, kind: 'animal', id: other.animal }
          if (other)
            return other.resident
              ? {
                  fraction: other.fraction,
                  kind: 'resident',
                  id: other.resident,
                }
              : { fraction: other.fraction, kind: 'scenery' }
          return undefined
        })
        const v = f.flight.velocity
        dir.set(v.x, v.y, v.z).normalize()
        const p = f.flight.position
        const tip = arrowLength - (hit ? sink : 0)
        orient(
          f.node,
          { x: p.x - dir.x * tip, y: p.y - dir.y * tip, z: p.z - dir.z * tip },
          dir,
        )
        if (!hit && f.flight.age < 6) continue
        flying.splice(i, 1)
        if (!hit) {
          scene.remove(f.node)
          shots.push({ arrow: f.id, kind: 'lost' })
          continue
        }
        if (hit.kind === 'resident' || hit.kind === 'animal') {
          scene.remove(f.node)
          shots.push({ arrow: f.id, kind: hit.kind, id: hit.id! })
          continue
        }
        stuck.push({ node: f.node, age: 0, inTarget: hit.kind === 'target' })
        shots.push(
          hit.kind === 'target'
            ? { arrow: f.id, kind: 'target', score: score(off, face.radius) }
            : { arrow: f.id, kind: 'scenery' },
        )
      }
      for (let i = stuck.length - 1; i >= 0; i--) {
        const s = stuck[i]!
        s.age += dt
        if (!s.inTarget && s.age > linger) {
          scene.remove(s.node)
          stuck.splice(i, 1)
        }
      }
      return shots
    },
    /** The player's arrows in the target, ready to be pulled out. */
    get inTarget() {
      return stuck.filter((s) => s.inTarget && !s.theirs).length
    },
    /**
     * Pulls the arrows out of the target; returns how many were the player's
     * (the other archer's are cleared too, and not counted).
     */
    collect() {
      let n = 0
      for (let i = stuck.length - 1; i >= 0; i--)
        if (stuck[i]!.inTarget) {
          if (!stuck[i]!.theirs) n++
          scene.remove(stuck[i]!.node)
          stuck.splice(i, 1)
        }
      return n
    },
    /** Near the target with arrows in it: the F prompt. */
    near(px: number, pz: number) {
      const any = stuck.some((s) => s.inTarget)
      const close = Math.hypot(px - x, pz - z) < 2.4 && any
      hint.hidden = !close
      if (close)
        hint.textContent =
          this.inTarget > 0
            ? `F · Collect arrows (${this.inTarget})`
            : 'F · Clear the target'
      return close
    },
    showMark(visible: boolean) {
      mark.hidden = !visible
    },
    setVisible(visible: boolean) {
      target.visible = visible
      for (const s of stuck) s.node.visible = visible
    },
    /** Another land: arrows in flight or lying about stay where they were. */
    leaveLoose() {
      for (const f of flying.splice(0)) scene.remove(f.node)
      for (let i = stuck.length - 1; i >= 0; i--)
        if (!stuck[i]!.inTarget) scene.remove(stuck.splice(i, 1)[0]!.node)
    },
  }
}
