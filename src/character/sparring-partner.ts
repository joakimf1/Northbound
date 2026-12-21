// Brand, the sparring partner in Ravnhavn's yard: the Frostfang raider model
// (axe and shield, docs/ASSET_INTAKE.md) driven by src/combat/sparring.ts.
// This module loads him, picks and blends his clips from the bout state and
// keeps him on the ground. The bout logic decides everything else.
import {
  AnimationMixer,
  Group,
  LoopOnce,
  Vector3,
  type AnimationAction,
  type Object3D,
} from 'three'
import {fallRig} from './fall.ts'
import {droppedAxe} from './dropped-axe.ts'
import { Models } from '../assets/models.ts'
import { characterUrl } from './residents.ts'
import type { Capsule } from '../combat/sweep.ts'
import { Sparring, type SparState } from '../combat/sparring.ts'
import { sites } from '../world/sites.ts'
import { dwellings } from '../world/ravnhavn-layout.ts'
import { bench, house, shed, timberPile } from '../world/homestead-layout.ts'

/** Buildings and stacks he walks round (fields and yards are open ground). */
const walls = [...sites, ...dwellings, house, shed, timberPile, bench]
/** True where Brand's body (0.35 m) would be inside a building. */
export function walled(x: number, z: number) {
  return walls.some(
    (w) => Math.abs(x - w.x) < w.w / 2 + 0.35 && Math.abs(z - w.z) < w.d / 2 + 0.35,
  )
}

/** His spot between the hearth house and the wood-edge cottage, west of the trailhead, facing it. */
export const yard = { x: -10.5, z: 26.5, yaw: -Math.PI / 2 }

const models = new Models(
  new Map([
    [
      'sparring-partner',
      {
        url: characterUrl('npc-frostfang-raider.glb'),
        metersPerUnit: 1,
        attribution:
          'Meshy Community model, rigged and animated by the owner (docs/ASSET_INTAKE.md)',
      },
    ],
  ]),
)

/** Clip per bout state; `walk` replaces `guard` while he steps. */
const clipFor: Record<SparState | 'walk' | 'flinch2', string> = {
  waiting: 'Idle_12',
  guard: 'Alert',
  walk: 'Walking',
  attack: 'Left_Slash',
  block: 'Block',
  flinch: 'Hit_React',
  flinch2: 'Hit_React_2',
  // Thrown off balance by a parry: the longer reaction, its own action.
  stagger: 'Hit_React',
  yielded: 'Surrender',
  won: 'Shrug',
}
/**
 * His axe in the right hand bone's frame (measured from the mesh: the head's
 * centroid is 0.62 m from the hand). The struck segment runs from part way
 * up the haft to just past the head, where the edge is.
 */
const axeHead = new Vector3(0.483, 0.334, -0.18)
const axeSpan = [0.35, 1.18] as const
const once = new Set(['attack', 'flinch', 'flinch2', 'stagger', 'yielded', 'won'])
const fade = 0.2

/**
 * `home` and `name` let the same raider stand elsewhere as someone else
 * (the outlaw on the holding lane, src/combat/outlaw.ts).
 */
export async function loadSparringPartner(
  parent: Object3D,
  height: (x: number, z: number) => number,
  home: { x: number; z: number; yaw: number } = yard,
  name = 'sparring-partner',
) {
  const { root: model, clips } = await models.instantiate('sparring-partner')
  const root = new Group()
  root.name = name
  // Meshy characters face +Z; the game's forward is -Z.
  model.rotation.y = Math.PI
  root.add(model)
  model.traverse((node) => {
    node.castShadow = true
    node.receiveShadow = true
    node.frustumCulled = false
  })
  parent.add(root)
  const mixer = new AnimationMixer(model)
  const actions = new Map<string, AnimationAction>()
  for (const [key, name] of Object.entries(clipFor)) {
    const clip = clips.find((c) => c.name === name)
    if (!clip) throw new Error('Sparring partner lacks clip ' + name)
    // Attacks and reactions must not carry him off his spot.
    const action = mixer.clipAction(key === 'stagger' ? clip.clone() : clip)
    if (once.has(key)) {
      action.setLoop(LoopOnce, 1)
      action.clampWhenFinished = true
    }
    actions.set(key, action)
  }
  const bout = new Sparring(home, undefined, Math.random, walled)
  let hand: Object3D | undefined
  model.traverse((node) => {
    if (!hand && /RightHand$/.test(node.name)) hand = node
  })
  // With the hand found, his touches are judged by sweeping the axe.
  bout.swept = !!hand
  const feet = ['LeftFoot', 'RightFoot'].map(key => model.getObjectByName('mixamorig' + key))
  const foot = new Vector3()
  const fall=fallRig(model,height)
  const drop=hand && droppedAxe(model,hand,root,height)
  let showing = ''
  function show(key: string) {
    if (key === showing) return
    const next = actions.get(key)!
    next.reset().setEffectiveWeight(1).play()
    const previous = actions.get(showing)
    if (previous) next.crossFadeFrom(previous, fade, false)
    showing = key
  }
  const target: Capsule = { x: home.x, z: home.z, y0: 0, y1: 0, radius: 0.32 }

  return {
    root,
    bout,
    /** His body as a target for the player's blade. */
    target,
    /** Call each frame after `bout.update`. */
    update(dt: number) {
      drop?.restore()
      fall?.restore()
      const s = bout.state
      const key =
        s === 'flinch'
          ? bout.flinchVariant
            ? 'flinch2'
            : 'flinch'
          : (s === 'guard' || s === 'waiting') && bout.pace > 0.2
            ? 'walk'
            : s
      // The same one-shot clip again (a second attack): play it from the top.
      const again =
        key === showing && once.has(key) && bout.time < 0.05 && actions.get(key)!.time > 0.3
      if (again) actions.get(key)!.reset().play()
      else show(key)
      actions.get('walk')!.timeScale = 0.6 + 0.6 * bout.pace
      mixer.update(dt)
      const ground = height(bout.x, bout.z)
      root.position.set(bout.x, ground, bout.z)
      root.rotation.y = bout.yaw
      target.x = bout.x
      target.z = bout.z
      target.y0 = ground + 0.55
      target.y1 = ground + 1.55
      root.updateMatrixWorld(true)
      // Reaction clips on this rig lift both soles. Ground the lower boot
      // before launching the fall, keeping the loose axe in the root frame.
      if (feet[0] && feet[1]) {
        model.position.y += ground + .13 - Math.min(
          feet[0].getWorldPosition(foot).y, feet[1].getWorldPosition(foot).y,
        )
        model.updateMatrixWorld(true)
      }
      fall?.update(bout.fallen,dt,bout.yaw)
      drop?.update(bout.disarmed,dt,!!bout.fallen)
    },
    /**
     * His axe in world space, from haft to edge, after `update`. False when
     * the model has no right hand.
     */
    axe(base: Vector3, tip: Vector3) {
      if (!hand || bout.disarmed || bout.fallen) return false
      hand.updateWorldMatrix(true, false)
      base.copy(axeHead).multiplyScalar(axeSpan[0]).applyMatrix4(hand.matrixWorld)
      tip.copy(axeHead).multiplyScalar(axeSpan[1]).applyMatrix4(hand.matrixWorld)
      return true
    },
    /** For the player's motor: he is solid. */
    body() {
      return {
        id: name,
        x: bout.x,
        y: height(bout.x, bout.z),
        z: bout.z,
        stature: 1.9,
      }
    },
  }
}
export const roadRaider = () => models.instantiate("sparring-partner")
