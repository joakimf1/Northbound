// Brand, the sparring partner in Ravnhavn's yard: the Frostfang raider model
// (axe and shield, docs/ASSET_INTAKE.md) driven by src/combat/sparring.ts.
// The outlaw fights the same bout with his own body and arms (brigands.ts).
// This module loads them, picks and blends his clips from the bout state and
// keeps them on the ground. The bout logic decides everything else.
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
import { characterUrl } from './character-files.ts'
import { foeBody } from './foe-body.ts'
import { withKick } from './foe-kick.ts'
import { brigand, brigands } from './brigands.ts'
import type { Capsule } from '../combat/sweep.ts'
import { foeAttacks, type FoeAttack } from '../combat/foe-attacks.ts'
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

/** Clip per bout state; `walk` replaces `guard` while he steps. Blocks and blows are told (foe-body.ts). */
const clipFor: Record<Exclude<SparState, 'attack' | 'block' | 'flinch' | 'stagger'> | 'walk', string> = {
  waiting: 'Idle_12',
  guard: 'Alert',
  walk: 'Walking',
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
/** The outlaw's hand axe in its own frame: up the haft to the edge. */
const haftSpan = [0.16, 0.6] as const
const once = new Set([...Object.keys(foeAttacks), 'yielded', 'won'])
const fade = 0.2
/** Slower than this share of his walk he shuffles in his guard. */
const shuffle = 0.7

/**
 * `home` and `name` let someone else fight the same bout elsewhere: 'outlaw'
 * is the outlaw on the holding lane (src/combat/outlaw.ts).
 */
export async function loadSparringPartner(
  parent: Object3D,
  height: (x: number, z: number) => number,
  home: { x: number; z: number; yaw: number } = yard,
  name = 'sparring-partner',
) {
  const outlaw = name === 'outlaw' ? await brigand('outlaw/own') : undefined
  const { root: model, clips } = outlaw ?? (await frostfang())
  const axe = outlaw?.weapon
  const stature = outlaw ? brigands.outlaw.stature : 1.9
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
  // What he has the clips for, he can do.
  const repertoire = (Object.keys(foeAttacks) as FoeAttack[]).filter((id) =>
    foeAttacks[id].strokes || clips.some((c) => c.name === foeAttacks[id].clip))
  const recorded = repertoire.flatMap((id) => (foeAttacks[id].clip ? [[id, foeAttacks[id].clip] as const] : []))
  for (const [key, name] of [...Object.entries(clipFor), ...recorded]) {
    const clip = clips.find((c) => c.name === name)
    if (!clip) throw new Error('Sparring partner lacks clip ' + name)
    const action = mixer.clipAction(clip)
    if (once.has(key)) {
      action.setLoop(LoopOnce, 1)
      action.clampWhenFinished = true
    }
    actions.set(key, action)
  }
  const bout = new Sparring(home, undefined, Math.random, walled, repertoire)
  let hand: Object3D | undefined
  model.traverse((node) => {
    if (!hand && /RightHand$/.test(node.name)) hand = node
  })
  // With his axe found, his touches are judged by sweeping it.
  bout.swept = outlaw ? !!axe : !!hand
  const feet = ['LeftFoot', 'RightFoot'].map(key => model.getObjectByName('mixamorig' + key))
  const foot = new Vector3()
  const fall=fallRig(model,height)
  const strokes = foeBody(root, model, axe)
  let swings = 0, swinging = Infinity, blows = 0, hurting = Infinity
  const drop=hand && (!outlaw || axe) && droppedAxe(model,hand,root,height,axe)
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
      strokes.restore()
      const s = bout.state
      const key =
        s === 'flinch' || s === 'stagger' || s === 'block'
          ? 'guard'
          : (s === 'guard' && bout.pace > shuffle) || (s === 'waiting' && bout.pace > 0.2)
            ? 'walk'
            : s === 'attack' ? (actions.has(bout.attack) ? bout.attack : 'guard') : s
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
      // The outlaw's clips already keep a boot on the ground.
      if (!outlaw && feet[0] && feet[1]) {
        model.position.y += ground + .13 - Math.min(
          feet[0].getWorldPosition(foot).y, feet[1].getWorldPosition(foot).y,
        )
        model.updateMatrixWorld(true)
      }
      if (s === 'attack') {
        if (bout.time < swinging) swings++
        swinging = bout.time
      } else swinging = Infinity
      const reels = s === 'flinch' || s === 'stagger'
      if (reels) {
        if (bout.time < hurting) blows++
        hurting = bout.time
      } else hurting = Infinity
      strokes.update(dt, {
        guard: key === 'guard',
        attack: s === 'attack' ? bout.attack : undefined,
        time: bout.time,
        count: swings,
        blocks: s === 'block',
        blow: reels ? { id: s === 'stagger' ? 'reeled' : bout.flinchVariant ? 'rocked' : 'doubled', count: blows } : undefined,
        taken: !!bout.fallen || s === 'yielded',
      }, height)
      fall?.update(bout.fallen,dt,bout.yaw)
      drop?.update(bout.disarmed,dt,!!bout.fallen)
    },
    /**
     * His axe in world space, from haft to edge, after `update`. False when
     * the model has no right hand.
     */
    axe(base: Vector3, tip: Vector3) {
      if (!hand || bout.disarmed || bout.fallen) return false
      if (outlaw) {
        if (!axe) return false
        axe.updateWorldMatrix(true, false)
        base.set(0, haftSpan[0], 0).applyMatrix4(axe.matrixWorld)
        tip.set(0, haftSpan[1], 0).applyMatrix4(axe.matrixWorld)
        return true
      }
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
        stature,
      }
    },
  }
}

/** Brand's body and arms, which the draug at the barrow has too. */
export async function frostfang() {
  const { root, clips } = await models.instantiate('sparring-partner')
  return { root, clips: withKick(clips) }
}
