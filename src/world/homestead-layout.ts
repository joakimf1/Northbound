// The vacant smallholding sits above the lower farms, on the west bank.
export const holdingId = 'ravnhavn:property/player-smallholding'
export const house = { x: -9, z: 67, w: 5.8, d: 4.6, h: 2.5, grade: 11.78 }
export const shed = {
  x: -3.2,
  z: 67.8,
  w: 2.75,
  d: 2.45,
  h: 1.72,
  grade: 12.02,
}
export const holdingLane = [
  [0.3, 54],
  [-0.55, 57.5],
  [-3.4, 60.2],
  [-6.3, 62.5],
  [-8.85, 64],
  [-9, 65],
] as const
// Measured approach elevations for the hillside between the trail and door.
const approachLevels = [7.53, 8.78, 9.69, 10.51, 11.28, 11.78] as const
export function holdingApproach(x: number, z: number) {
  for (let i = 1; i < holdingLane.length; i++) {
    const [ax, az] = holdingLane[i - 1]!,
      [bx, bz] = holdingLane[i]!
    if (z < az || z > bz) continue
    const along = (z - az) / (bz - az)
    return {
      lateral: Math.abs(x - (ax + (bx - ax) * along)),
      height:
        approachLevels[i - 1]! +
        (approachLevels[i]! - approachLevels[i - 1]!) * along,
    }
  }
}
export const chest = { x: -10.55, z: 68.17, w: 1.04, d: 0.55, h: 0.55 }
export const bench = { x: -5.15, z: 65.35, w: 1.32, d: 0.58, h: 0.85 }
export const timberPile = { x: -1.45, z: 64.3, w: 2.04, d: 0.8, h: 0.69 }
export const repairPoint = { x: -3.2, z: 66.15 }
export const barleyPlot = { x: -13.55, z: 63.5, w: 3.05, d: 3.4 }
export const holdingTargets = [
  { id: 'chest', x: chest.x, z: chest.z - 0.52, label: 'Open chest' },
  { id: 'bench', x: bench.x, z: bench.z - 0.49, label: 'Use workbench' },
  {
    id: 'barley',
    x: barleyPlot.x + barleyPlot.w / 2 + 0.52,
    z: barleyPlot.z,
    label: 'Barley plot',
  },
  { id: 'roof', ...repairPoint, label: 'Repair shed roof' },
  {
    id: 'wood',
    x: timberPile.x - 1.42,
    z: timberPile.z,
    label: 'Collect storm-felled timber',
  },
] as const

const wall = 0.18
export const houseWalls = [
  { x: house.x - house.w / 2, z: house.z, w: wall, d: house.d, h: house.h },
  { x: house.x + house.w / 2, z: house.z, w: wall, d: house.d, h: house.h },
  { x: house.x, z: house.z + house.d / 2, w: house.w, d: wall, h: house.h },
  ...[-1, 1].map((side) => ({
    x: house.x + side * 1.82,
    z: house.z - house.d / 2,
    w: 2.16,
    d: wall,
    h: house.h,
  })),
] as const
