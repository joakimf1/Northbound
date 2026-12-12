// Character lab course. One definition feeds both the collision world and the
// visible meshes, so what the player sees is what the controller collides with.
// Meters, Y up. The spawn faces negative Z, matching the M0 view convention.

export type Surface = 'ground' | 'stone' | 'timber' | 'ramp' | 'blocker'
export type Vec3 = readonly [number, number, number]

export interface BoxBlock {
  id: string
  shape: 'box'
  surface: Surface
  center: Vec3
  size: Vec3
}

/** Convex solid given by its corner points (flat x,y,z triples). */
export interface HullBlock {
  id: string
  shape: 'hull'
  surface: Surface
  points: number[]
}

export type LabBlock = BoxBlock | HullBlock

export interface LabSign {
  text: string
  position: Vec3
}

export interface LabLayout {
  spawn: Vec3
  killHeight: number
  blocks: LabBlock[]
  signs: LabSign[]
}

const box = (
  id: string,
  surface: Surface,
  center: Vec3,
  size: Vec3,
): BoxBlock => ({ id, shape: 'box', surface, center, size })

/** Solid staircase rising toward negative Z, ending in a landing. */
function stairs(
  id: string,
  x: number,
  z0: number,
  width: number,
  rise: number,
  run: number,
  count: number,
): LabBlock[] {
  const blocks: LabBlock[] = []
  for (let i = 0; i < count; i++) {
    const top = (i + 1) * rise
    blocks.push(
      box(
        id + ':step-' + i,
        i % 2 ? 'stone' : 'timber',
        [x, top / 2, z0 - (i + 0.5) * run],
        [width, top, run],
      ),
    )
  }
  const top = count * rise
  blocks.push(
    box(
      id + ':landing',
      'stone',
      [x, top / 2, z0 - count * run - 1.5],
      [width, top, 3],
    ),
  )
  return blocks
}

/** Wedge rising toward negative Z at a fixed angle, ending in a landing. */
function ramp(
  id: string,
  x: number,
  z0: number,
  width: number,
  degrees: number,
  height: number,
): LabBlock[] {
  const length = height / Math.tan((degrees * Math.PI) / 180)
  const z1 = z0 - length
  const points: number[] = []
  for (const side of [-width / 2, width / 2]) {
    points.push(x + side, 0, z0, x + side, 0, z1, x + side, height, z1)
  }
  return [
    { id: id + ':slope', shape: 'hull', surface: 'ramp', points },
    box(
      id + ':landing',
      'stone',
      [x, height / 2, z1 - 1.5],
      [width, height, 3],
    ),
  ]
}

export function createLabLayout(): LabLayout {
  const blocks: LabBlock[] = [
    box('lab:ground', 'ground', [0, -0.5, -10], [120, 1, 120]),
  ]
  const signs: LabSign[] = []
  const stairSets = [
    { rise: 0.15, run: 0.3 },
    { rise: 0.2, run: 0.28 },
    { rise: 0.3, run: 0.32 },
  ]
  stairSets.forEach(({ rise, run }, i) => {
    const x = -14 + i * 4
    const count = Math.round(1.2 / rise)
    blocks.push(...stairs('lab:stairs-' + rise, x, -4, 3, rise, run, count))
    signs.push({ text: rise * 100 + ' cm steps', position: [x, 2.5, -3.4] })
  })
  // A single ledge above the autostep limit. The controller must not climb it.
  blocks.push(box('lab:ledge-45', 'blocker', [-2, 0.225, -5], [3, 0.45, 2]))
  signs.push({ text: '45 cm ledge', position: [-2, 1.6, -3.4] })
  ;[15, 30, 40, 50].forEach((degrees, i) => {
    const x = 4 + i * 4
    blocks.push(...ramp('lab:ramp-' + degrees, x, -4, 3, degrees, 1.5))
    signs.push({ text: degrees + '° slope', position: [x, 2.5, -3.4] })
  })
  // Covered passage and pillars give the camera something to collide with.
  blocks.push(
    box('lab:passage-west', 'stone', [-1.9, 1.3, -20], [0.6, 2.6, 8]),
    box('lab:passage-east', 'stone', [1.9, 1.3, -20], [0.6, 2.6, 8]),
    box('lab:passage-roof', 'timber', [0, 2.75, -20], [4.4, 0.3, 8]),
  )
  signs.push({ text: 'Camera passage', position: [0, 3.4, -15.6] })
  for (let i = 0; i < 4; i++) {
    blocks.push(
      box('lab:pillar-' + i, 'stone', [-14 + i * 3.2, 1.5, -20], [0.7, 3, 0.7]),
    )
  }
  return { spawn: [0, 0, 8], killHeight: -25, blocks, signs }
}
