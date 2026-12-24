// Each lot is a single joinery plan, baked near and far only when its stage changes.
import { Vector3 as V } from 'three'
import type { Lot } from './farm-layout.ts'
import { palette as timber, type Joinery } from './joinery.ts'
import { basket, cord, sack } from './wares.ts'

type Ground = (x: number, z: number) => number
const iron = 0x373739
const ends = [-1, 1] as const

function wharf(j: Joinery, { x, y, z, w, d }: Lot, phase: number) {
  for (const side of ends) {
    const px = x + side
    for (const offset of [-3.6, -1.2, 1.2, 3.6]) {
      const pz = z + offset
      j.log(new V(px, -3, pz), new V(px, y + .4, pz), .105, j.tone(timber.grey))
      for (let i = 0; i < 4; i++)
        j.ring(new V(px, y + .18 + .022 * i, pz), new V(0, 1, 0), new V(1, 0, 0),
          new V(0, 0, 1), .11, .014, j.tone(0xae8957))
    }
    if (phase > 1) {
      j.board(x + side * .76, y - .17, z, .21, .2, d, timber.dark)
      for (const shift of [-2.4, 0, 2.4])
        cord(j, [new V(px, y + .24, z + shift - 1.2), new V(px, y + .06, z + shift),
          new V(px, y + .24, z + shift + 1.2)], .024, j.tone(0xa6824e))
    }
  }
  if (phase < 3) return
  for (let i = 0; i < 36; i++)
    j.board(x, y - .04, z + d * ((i + .5) / 36 - .5), w + .08 * j.rng(), .08, d / 36 - .007, timber.grey)
  basket(j, new V(x - .63, y, z - 2.9), .23, .38, { handle: true })
  sack(j, new V(x - .65, y, z - 2.35), .2, .36)
}

function front(j: Joinery, lot: Lot, ground: Ground) {
  const { x, y, z, d, id } = lot
  const face = z - d / 2 - .18
  const gate = id === 'stable'
  const width = gate ? 2 : 1.08
  const boards = gate ? 12 : 7
  j.board(x, y + .94, face, width + .26, 1.97, .08, timber.tar)
  for (let i = 0; i < boards; i++) {
    const cx = x + width * ((i + .5) / boards - .5)
    j.board(cx, y + .91, face - .062, width / boards - .008, 1.8, .055,
      id === 'hamlet' ? 0x824435 : gate ? timber.grey : timber.warm)
  }
  for (const side of ends) {
    j.board(x + side * (width / 2 + .08), y + 1, face - .09, .15, 2.06, .16, timber.dark)
    for (const h of [.32, 1.52]) {
      const hx = x + side * (width / 2 - .17)
      j.board(hx, y + h, face - .11, .34, .064, .042, iron, 'plain')
      j.ball('plain', new V(hx - side * .09, y + h, face - .136), .023, j.tone(0x898781))
    }
  }
  j.board(x, y + 1.98, face - .1, width + .55, .17, .19, timber.dark)
  j.ring(new V(x + .22, y + .94, face - .14), new V(0, 0, -1), new V(0, 1, 0),
    new V(1, 0, 0), .086, .014, j.tone(0xb9894e), 'plain')
  const steps = Math.max(1, Math.ceil((y - ground(x, face - .7)) / .2))
  for (let i = 0; i < steps; i++)
    j.board(x, y - .11 - .19 * i, face - .18 - i * .23, width + .3, .21, .32, timber.grey)
  if (id === 'smithy') {
    const cx = x - 1.47
    j.stack(cx, z, .85, .83, y, y + 4.15)
    j.stack(cx, face - .32, .89, .65, ground(cx, face - .32) - .1, y + .8)
    j.board(cx, y + .81, face - .32, .77, .1, .6, iron, 'plain')
    for (let i = 0; i < 18; i++)
      j.ball('plain', new V(cx + j.rng() * .51 - .25, y + .88, face - .18 - j.rng() * .29),
        .074, j.tone(i % 3 ? 0x382c28 : 0xd66429), { lumps: .2 })
  } else if (id === 'storehouse') {
    for (const side of ends) {
      const sx = x + side * 1.16
      sack(j, new V(sx, ground(sx, face - .33), face - .33), .28, .64, { yaw: side })
    }
  } else if (gate) {
    const tx = x + 1.88, tz = face - .4, ty = ground(tx, tz)
    for (const s of ends) {
      j.board(tx + s * .58, ty + .34, tz, .09, .59, .62, timber.dark)
      j.board(tx, ty + .44, tz + s * .25, 1.3, .34, .09, timber.grey)
    }
    j.board(tx, ty + .52, tz, 1.1, .12, .45, 0x575948, 'plain')
  } else {
    j.stack(x + 1.5, z + .38, .68, .65, y + 2.2, y + 4.07)
    j.shield(new V(x - 1.6, y + 1.29, face - .04), new V(0, 0, -1), new V(0, 1, 0),
      .42, 0x35545a, 0xc19659, .4)
    basket(j, new V(x + 1.5, ground(x + 1.5, face - .34), face - .34), .32, .52)
  }
}

export function buildLot(j: Joinery, lot: Lot, phase: number, ground: Ground) {
  if (lot.id === 'pier') return wharf(j, lot, phase)
  const { x, y, z, w, d, id } = lot
  const top = y + 2.24, rise = d * .32
  j.footing(x, z, w, d, y, ground)
  for (let i = 0; i < 16; i++)
    j.board(x, y + .04, z + d * ((i + .5) / 16 - .5), w, .08, d / 16 - .005, timber.grey)
  if (phase < 3) {
    for (const side of ends) {
      const edge = z + side * d / 2
      for (const end of ends) {
        const cx = x + end * w / 2
        j.log(new V(cx, y, edge), new V(cx, top, edge), .12, j.tone(timber.dark))
        j.log(new V(cx, y + .12, edge), new V(cx - end * .9, y + 1.27, edge), .066, j.tone(timber.pale))
      }
      if (phase === 2) {
        j.board(x, top, edge, w + .5, .17, .2, timber.warm)
        for (let i = 0; i < 6; i++) {
          const cx = x + w * (i / 5 - .5)
          j.log(new V(cx, top - .13, edge + side * .23), new V(cx, top + rise, z), .09, j.tone(timber.warm))
        }
      }
    }
    if (phase === 2) j.board(x, top + rise, z, w + .6, .23, .2, timber.dark)
    for (let i = 0; i < 6; i++)
      j.log(new V(x - w * .4, y + .22 + .19 * (i % 3), z + Math.floor(i / 3) * .25),
        new V(x + w * .4, y + .22 + .19 * (i % 3), z + Math.floor(i / 3) * .25), .106, j.tone(timber.pale))
    return
  }
  j.logWalls(x, z, w, d, y, top - y)
  for (const end of ends) j.gable(x + end * w / 2, z, d, top, rise + .06, end)
  const roof = { x, y: top + rise + .12, z, length: w + .92, depth: d + 1, drop: rise + .32, sag: .045 }
  const turf = id === 'stable' || (id === 'hamlet' && w > 5.5)
  const spots = turf ? j.sod(roof) : undefined
  if (!turf) j.shakes(roof, { moss: .36, color: id === 'smithy' ? 0x53453b : timber.shake })
  j.bargeboards(roof, { carved: id === 'hamlet', cover: turf ? .19 : .1 })
  front(j, lot, ground)
  return spots
}
