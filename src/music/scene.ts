// What the music goes by: where the traveller is and at what hour, and how
// hard they are pressed in a fight. Pure.
import { iron, vik } from '../world/hrafnfjord.ts'
import type { Danger } from './battle.ts'
import type { Mood } from './tunes.ts'

/** The villages, and how far out their music carries. */
const villages = [{ x: 4, z: 34, reach: 78 }, { ...vik, reach: 62 }, { ...iron, reach: 58 }]

export function moodAt(at: { x: number; z: number }, hour: number, afloat: boolean, settled?: boolean): Mood {
  if (afloat) return 'sea'
  const dark = hour < 5 || hour >= 20.5
  if (settled ?? villages.some((v) => Math.hypot(at.x - v.x, at.z - v.z) < v.reach)) return dark || hour >= 18 ? 'evening' : 'village'
  return dark ? 'night' : 'road'
}

/** Someone who may be fighting the traveller; combat/arms.ts keeps the list. */
export interface Foe {
  id: string
  capsule: { x: number; z: number }
  health?: () => { hp: number; player: number; engaged: boolean }
}

/** 0 at peace, 1 a bout for practice, 2 a foe, 3 several of them, or one wound left to bear. */
export function dangerFrom(foes: readonly Foe[], at: { x: number; z: number }): 0 | Danger {
  let danger: 0 | Danger = 0, against = 0
  for (const foe of foes) {
    const state = foe.health?.()
    if (!state?.engaged || state.hp <= 0 || Math.hypot(foe.capsule.x - at.x, foe.capsule.z - at.z) > 24) continue
    if (foe.id === 'partner') {
      danger = danger || 1
      continue
    }
    against++
    danger = against > 1 || state.player <= 1 ? 3 : danger === 3 ? 3 : 2
  }
  return danger
}
