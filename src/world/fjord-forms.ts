import * as T from 'three'
import { random } from './cove.ts'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Weld before shaping so the normal field runs across the texture seam.
// Yard projects the stone grain after placing the finished piece.
const balls = new Map<number, T.BufferGeometry>()
function ball(level: number) {
  let g = balls.get(level)
  if (!g) {
    const round = new T.IcosahedronGeometry(1, level)
    round.deleteAttribute('normal')
    round.deleteAttribute('uv')
    balls.set(level, (g = mergeVertices(round)))
  }
  return g.clone()
}

/**
 * A stone about 1 in every direction from its middle. Small ones are rounded
 * cobbles. A `large` one is broken off: flat faces at odd angles with worn
 * edges between them; a number asks for so many splits of each side, for
 * stones that are taller than a man. `splits` does the same for the cobbles.
 */
export function stone(seed: number, large: boolean | number = false, splits = 2) {
  const g = ball(large === true ? 3 : large || splits)
  const p = g.attributes.position!
  if (large) {
    const rng = random(Math.round(seed * 7919) + 11)
    // The six sides of a rough block, and the corners knocked off it.
    const faces = Array.from({ length: 13 }, (_, i) => {
      const n = i < 6
        ? new T.Vector3(+(i >> 1 === 0), +(i >> 1 === 1), +(i >> 1 === 2)).multiplyScalar(i % 2 ? 1 : -1)
        : new T.Vector3(rng() - 0.5, (rng() - 0.5) * 0.9, rng() - 0.5).normalize()
      if (i < 6) n.x += 0.36 * (rng() - 0.5), n.y += 0.3 * (rng() - 0.5), n.z += 0.36 * (rng() - 0.5)
      n.normalize()
      return n.divideScalar(i < 6 ? 0.86 + 0.16 * rng() : 0.9 + 0.26 * rng())
    })
    const at = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      at.fromBufferAttribute(p, i)
      let sum = 0
      for (const face of faces) sum += Math.max(0, at.dot(face)) ** 13
      const { x, y, z } = at, rough = Math.sin(9 * x + 5 * z + seed) * Math.cos(8 * y - 4 * x - seed)
      at.multiplyScalar(sum ** (-1 / 13) * (1 + 0.022 * rough + 0.012 * Math.sin(21 * z + 17 * y + seed)))
      p.setXYZ(i, at.x, at.y, at.z)
    }
  } else {
    const flatten = (v: number) => v * (1.46 - .46 * v * v)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const r = 1 + .085 * Math.sin(5*x + 3*z + seed) * Math.cos(6*y - seed)
      p.setXYZ(i, r * flatten(x) + .1*y, r * flatten(y), r * flatten(z))
    }
  }
  g.computeVertexNormals()
  return g
}

// Cross sections run from the cut end of the dried cod to the fork of its tail.
export function stockfish(seed: number) {
  const profile = [
    [.008, 0], [.045, .003], [.067, .012], [.084, .09], [.09, .19], [.087, .3], [.079, .4], [.066, .51], [.052, .61],
    [.035, .72], [.022, .82], [.026, .87], [.055, .93], [.092, 1],
  ].map(([r,y]) => new T.Vector2(r,y))
  const g = new T.LatheGeometry(profile, 14)
  const p = g.attributes.position!
  const tones = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const tail = y > .86
    const shade = (tail ? .51 : .83) + x * 3 + .07*Math.sin(26*y + seed)
    tones.push(shade, shade, shade)
    p.setXYZ(i, x + .027*Math.sin(5*y + seed), y - (y === 1 ? .065*(1-Math.abs(x)/.092) : 0),
      z * (tail ? .09 : .53))
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  g.computeVertexNormals()
  return g
}

// Continuous folds across stitched panels. The front hem hangs over the spar.
export function awning(panel: number) {
  const g = new T.PlaneGeometry(1, 1, 8, 12)
  const p = g.attributes.position!
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i)
    const x = (panel - 4 + u) * .42
    const row = Math.floor(i / 9)
    const depth = Math.min(row / 10, 1)
    const hem = Math.max(0, row - 10) / 2
    const fold = .023*Math.sin(15*x + depth) + .012*Math.cos(30*x - depth)
    const sag = .12*(1 - Math.min(1, (x / 1.65)**2))
    const y = 2.5 - sag + .36*Math.sin(depth*Math.PI) + fold
    p.setXYZ(i, x, y - hem*(.25 - .17*u*u), 1.3 - 2.6*depth - hem*(.04 + fold))
  }
  g.computeVertexNormals()
  return g
}
