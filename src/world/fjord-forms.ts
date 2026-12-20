import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Weld before shaping so the normal field runs across the texture seam.
// Yard projects the stone grain after placing the finished piece.
const stones = [1, 3].map(level => {
  const g = new T.IcosahedronGeometry(1, level)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  return mergeVertices(g)
})

export function stone(seed: number, large = false) {
  const g = stones[large ? 1 : 0]!.clone()
  const p = g.attributes.position!
  const flatten = (v: number) => v * (1.46 - .46 * v * v)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const r = 1 + .085 * Math.sin(5*x + 3*z + seed) * Math.cos(6*y - seed)
    p.setXYZ(i, r * flatten(x) + .1*y, r * flatten(y), r * flatten(z))
  }
  g.computeVertexNormals()
  return g
}

// Cross sections run from the cut end of the dried cod to the fork of its tail.
export function stockfish(seed: number) {
  const profile = [
    [.008, 0], [.067, .01], [.09, .19], [.079, .4], [.052, .61],
    [.022, .82], [.026, .87], [.092, 1],
  ].map(([r,y]) => new T.Vector2(r,y))
  const g = new T.LatheGeometry(profile, 10)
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
