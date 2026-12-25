// What stands behind Westreach: fells on both sides, the white shield of the
// ice in the north, and the Smoking Mountain over the lava.
import * as T from 'three'
import { mountains, type Mass } from '../world/mountains.ts'
import { vapours } from './waters.ts'

/** The skyline's own units are three metres. */
const scale = 3
const smoking = { x: -330, z: -455, peak: 178 }
const masses: readonly Mass[] = [
  [10, -345, 210, 135, 84],
  [176, -372, 190, 160, 112],
  [336, -262, 190, 200, 104],
  [322, -58, 178, 178, 78],
  [-318, -60, 172, 170, 82],
  [-60, -590, 320, 210, 176],
  [120, -600, 300, 220, 168],
  [-440, -250, 190, 260, 120],
  [430, -420, 220, 230, 158],
  [smoking.x, smoking.z, 360, 330, smoking.peak, true],
]

export function skyline(time: T.IUniform<number>) {
  const root = new T.Group()
  root.name = 'westreach:skyline'
  const fells = mountains(masses)
  fells.scale.setScalar(scale)
  // The smoke of the mountain leans away with the wind for a mile.
  const smoke = vapours(time, [
    { x: smoking.x * scale, y: smoking.peak * scale * 0.93, z: smoking.z * scale, spread: 30, size: 120, rise: 7, life: 44, dense: 0.2, count: 44 },
  ], 6000)
  root.add(fells, smoke)
  return { root, fells }
}
