import * as T from 'three'
import { leafShadow } from '../core/shadow-filter.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './cove.ts'
import { fadeLevels, type Species } from './grove.ts'
import { edgewiseShader, vegetationDepth, vegetationWind } from './vegetation-wind.ts'

// One cutout picture for both levels and the shadow pass: thin twigs that
// fork from the middle and hang, with small leaves and air between them.
export function birchSpray() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rng = random(9391)
  ctx.lineCap = 'round'
  const leaves: [number, number, number, number][] = []
  function twig(x: number, y: number, angle: number, length: number, thick: number, depth: number) {
    let u = x,
      v = y,
      a = angle
    const steps = Math.ceil(length / 9)
    for (let i = 0; i < steps; i++) {
      const U = u + Math.cos(a) * 9,
        V = v + Math.sin(a) * 9
      ctx.strokeStyle = depth ? '#7d6f58' : '#6b5d4a'
      ctx.lineWidth = Math.max(1.4, thick * (1 - i / steps))
      ctx.beginPath()
      ctx.moveTo(u, v)
      ctx.lineTo(U, V)
      ctx.stroke()
      u = U
      v = V
      a += (rng() - 0.5) * 0.42 + Math.cos(a) * 0.035
      if (i > 0) {
        for (let k = 0; k < (depth ? 2 : 1); k++)
          leaves.push([u + (rng() - 0.5) * 30, v + (rng() - 0.5) * 26 + 5, a + (rng() - 0.5) * 2, 7 + rng() * 6.5])
      }
      if (!depth && i % 2 === 1)
        twig(u, v, a + (i % 4 === 1 ? 1 : -1) * (0.5 + 0.6 * rng()), length * (0.3 + 0.3 * rng()), 2.4, 1)
    }
  }
  for (let j = 0; j < 11; j++) twig(size / 2, size / 2, j * 2.4, 150 + 70 * rng(), 5, 0)
  // Dark leaves first, sunlit ones on top.
  const tones = ['#77865c', '#93a573', '#b3bf8b', '#cfd8a4', '#f0eec0']
  leaves.forEach(([x, y, a, r], i) => {
    if (x < 20 || y < 8 || x > size - 8 || y > size - 8) return
    const layer = Math.min(4, Math.floor((i / leaves.length) * 3.4 + rng() * 1.7))
    ctx.fillStyle = tones[layer]!
    const c = Math.cos(a),
      s = Math.sin(a)
    // A pointed birch leaf.
    ctx.beginPath()
    ctx.moveTo(x - c * r, y - s * r)
    ctx.quadraticCurveTo(x - s * r * 0.9 - c * r * 0.2, y + c * r * 0.9 - s * r * 0.2, x + c * r, y + s * r)
    ctx.quadraticCurveTo(x + s * r * 0.9 - c * r * 0.2, y - c * r * 0.9 - s * r * 0.2, x - c * r, y - s * r)
    ctx.fill()
  })
  // Reserve a solid texel patch for the woody limbs.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 20, 20)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A single wrap around each trunk. The trees' different rotations expose
// different strips of the same bark without adding batches to streamed tiles.
// The lowest quarter of the trunk, which stands at eye height, has the lower
// half of the picture (`stem`).
export function birchBark() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  const rng = random(317), { width: wide, height: tall } = canvas
  const ground = ctx.createLinearGradient(0, 0, 0, tall)
  ground.addColorStop(0, '#8d8173')
  ground.addColorStop(.16, '#cbc4b6')
  ground.addColorStop(.4, '#e4e0d4')
  ground.addColorStop(.8, '#dbd6c9')
  ground.addColorStop(.92, '#b4ad9f')
  ground.addColorStop(1, '#716a5e')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, wide, tall)
  /** Draws across the seam, so that the picture closes round the trunk. */
  const round = (x: number, draw: (x: number) => void) => {
    for (const offset of [0, -wide, wide]) draw(x + offset)
  }
  const spot = (x: number, y: number, w: number, h: number, lean: number) => round(x, (x) => {
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, lean, 0, Math.PI * 2)
    ctx.fill()
  })
  // Rosy and grey bands where the outer skin has peeled.
  for (let i = 0; i < 340; i++) {
    ctx.globalAlpha = .03 + rng() * .07
    ctx.fillStyle = ['#8f8375', '#fffdf6', '#c9a98f'][i % 3]!
    spot(rng() * wide, rng() * tall, 20 + rng() * 90, 2 + rng() * 14, (rng() - .5) * .12)
  }
  // Lenticels: short dashes across the stem, hardly thicker than a line.
  for (let i = 0; i < 2600; i++) {
    const long = i % 17 === 0, w = long ? 7 + rng() * 13 : 1.5 + rng() * rng() * 9
    ctx.globalAlpha = long ? .4 + rng() * .4 : .16 + rng() * .42
    ctx.fillStyle = i % 5 ? '#4d4238' : '#2c2622'
    spot(rng() * wide, rng() * tall, w, long ? .8 + rng() * .9 : .45 + rng() * .5, (rng() - .5) * .16)
  }
  // Where a branch was shed: a dark brow over a rough scar.
  for (let i = 0; i < 11; i++) {
    const x = rng() * wide, y = 90 + (i + rng()) * 160, w = 11 + rng() * 13
    round(x, (x) => {
      ctx.strokeStyle = ctx.fillStyle = '#25201c'
      ctx.lineCap = 'round'
      for (let k = 0; k < 7; k++) {
        ctx.globalAlpha = .15
        ctx.lineWidth = 1.5 + k * 1.1
        const reach = w * (1.15 - k * .13)
        ctx.beginPath()
        ctx.moveTo(x - reach, y + w * .55)
        ctx.quadraticCurveTo(x, y - w * .8 + k, x + reach, y + w * .5)
        ctx.stroke()
      }
    })
    ctx.fillStyle = '#25201c'
    for (let k = 0; k < 26; k++) {
      ctx.globalAlpha = .08 + rng() * .3
      spot(x + (rng() - .5) * w * 1.1, y + w * (.1 + .6 * rng()), .8 + rng() * w * .16, .6 + rng() * 1.8, (rng() - .5) * .6)
    }
  }
  // Old bark at the foot: rough and dark, split up the stem in long cracks.
  const foot = (y: number) => T.MathUtils.smoothstep(y, tall * .76, tall)
  for (let i = 0; i < 5200; i++) {
    const y = tall * (.74 + .27 * Math.sqrt(rng()))
    if (rng() > foot(y) * 1.1) continue
    ctx.globalAlpha = .1 + rng() * .3
    ctx.fillStyle = i % 5 ? '#39322b' : '#ddd8cc'
    spot(rng() * wide, y, .4 + rng() * 1.2, 2 + rng() * 8, (rng() - .5) * .7)
  }
  ctx.strokeStyle = '#1f1a17'
  for (let i = 0; i < 330; i++) {
    let y = tall * (.72 + .29 * Math.sqrt(rng()))
    if (rng() > foot(y) * 1.4 + .05) continue
    const steps = 3 + Math.floor(rng() * 6), thick = .8 + rng() * 2.6 * foot(y)
    let x = rng() * wide
    ctx.globalAlpha = .4 + rng() * .45
    for (let k = 0; k < steps; k++) {
      const X = x + (rng() - .5) * 9, Y = y + 5 + rng() * 11
      ctx.lineWidth = thick * Math.sin((Math.PI * (k + .7)) / (steps + .4))
      round(0, (offset) => {
        ctx.beginPath()
        ctx.moveTo(x + offset, y)
        ctx.lineTo(X + offset, Y)
        ctx.stroke()
      })
      x = X
      y = Y
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.anisotropy = 4
  return map
}

function painted(g: T.BufferGeometry, colour: number) {
  const { r, g: green, b } = new T.Color(colour)
  const count = g.attributes.position!.count
  g.setAttribute('color', new T.Float32BufferAttribute(
    Array.from({ length: count * 3 }, (_, i) => [r, green, b][i % 3]!), 3))
  return g
}

// A birch crown one unit high: limbs climb around the stem and carry hanging
// sprays of leaves through an egg-shaped crown. The leaves are lit as one
// rounded crown, not as the flat cards they are drawn on.
function birchCrown(far = false) {
  const parts: T.BufferGeometry[] = [],
    rng = random(418)
  const middle = new T.Vector3(0, 0.62, 0)
  const sprays = far ? 24 : 40
  for (let i = 0; i < sprays; i++) {
    const t = (i + 0.5) / sprays
    const a = i * 2.4 + rng() * 0.5,
      y = 0.34 + 0.63 * t
    // Widest a little below the middle, thin at the top.
    const bulge = Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.8
    const r = 0.17 * bulge * (0.35 + 0.65 * Math.sqrt(rng()))
    const at = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    if (!far && i % 3 === 0) {
      const root = new T.Vector3(0, y - 0.05 - r * 0.75, 0)
      const dir = at.clone().sub(root)
      const limb = new T.CylinderGeometry(.0022,.0062,dir.length(),5,1,true)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0,1,0),dir.clone().normalize()))
        .translate(...root.clone().add(at).multiplyScalar(.5).toArray())
      const uv = limb.attributes.uv!
      for (let j=0;j<uv.count;j++) uv.setXY(j,.018,.982)
      parts.push(painted(limb,0x655744))
    }
    const tint = new T.Color(0x66804a).lerp(new T.Color(0x9bb068), rng() * 0.65 + 0.35 * t)
    const scale = (far ? 1.24 : 1) * (0.86 + 0.34 * rng()) * (1 - 0.34 * t)
    for (let k = 0; k < 2; k++) {
      const spray = new T.PlaneGeometry(.25 * scale, .235 * scale)
        .rotateX(k ? -1.12 : -.24)
        .rotateZ((rng() - .5) * .9)
        .rotateY(a + k * 1.7 + rng())
        .translate(at.x, at.y, at.z)
      const uv = spray.attributes.uv!
      for (let j=0;j<uv.count;j++) uv.setX(j,.045+.955*uv.getX(j))
      const p = spray.attributes.position!, normal = spray.attributes.normal!
      const colours = []
      for (let j=0;j<p.count;j++) {
        const out = new T.Vector3().fromBufferAttribute(p,j).sub(middle)
        out.y = out.y * .62 + .06
        // Deep inside and low in the crown the leaves stand in shade.
        const open = T.MathUtils.clamp(.52 + 2.1 * Math.hypot(out.x,out.z) + .5 * out.y, .45, 1.1)
        out.normalize()
        normal.setXYZ(j,out.x,out.y,out.z)
        colours.push(tint.r*open,tint.g*open,tint.b*open)
      }
      spray.setAttribute('color',new T.Float32BufferAttribute(colours,3))
      parts.push(spray)
    }
  }
  return mergeGeometries(parts)
}

/** What throws a birch's shadow: ragged clumps of leaves. In the shadow map
 * the cards of the crown filled out to plain squares. */
function birchShade() {
  const rng = random(77), pos: number[] = [], uv: number[] = []
  const clumps = 76, sides = 10
  const at = new T.Vector3(), out = new T.Vector3(), turn = new T.Quaternion(), tilt = new T.Euler()
  for (let i = 0; i < clumps; i++) {
    const t = (i + 0.5) / clumps, a = i * 2.4 + rng()
    const bulge = Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.8,
      r = 0.235 * bulge * Math.sqrt(rng())
    at.set(Math.cos(a) * r, 0.34 + 0.63 * t, Math.sin(a) * r)
    turn.setFromEuler(tilt.set((rng() - 0.5) * 1.8, rng() * 6.3, (rng() - 0.5) * 1.8))
    const size = 0.1 * (1 - 0.3 * t)
    const rim = Array.from({ length: sides }, (_, k) => {
      const angle = (k / sides) * Math.PI * 2, reach = size * (k % 2 ? 0.42 + 0.3 * rng() : 0.8 + 0.5 * rng())
      return out.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach).applyQuaternion(turn).add(at).toArray()
    })
    for (let k = 0; k < sides; k++) {
      pos.push(...at.toArray(), ...rim[k]!, ...rim[(k + 1) % sides]!)
      uv.push(0, 0, 0, 0, 0, 0)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  return g
}

export function birch(): Species {
  const stem = (sides: number) => {
    const g = new T.CylinderGeometry(0.003, 0.02, 1, sides, 4, true).translate(0, 0.48, 0)
    const uv = g.attributes.uv!
    for (let i = 0; i < uv.count; i++) uv.setY(i, [0, 0.5, 0.68, 0.85, 1][Math.round(uv.getY(i) * 4)]!)
    return g
  }
  const bark = new T.MeshLambertMaterial({ map: birchBark() })
  const leaves = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: birchSpray(),
    alphaTest: 0.34,
  })
  leafShadow(leaves)
  leaves.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      // Both faces of a leaf card belong to the same side of the crown.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + edgewiseShader)
  }
  fadeLevels(leaves)
  vegetationWind(bark, 0.044)
  vegetationWind(leaves, 0.044)
  return {
    crown: [birchCrown(), birchCrown(true)],
    shade: birchShade(),
    shadeLook: new T.MeshBasicMaterial({ side: T.DoubleSide }),
    stem: [stem(12), stem(5)],
    leaves,
    bark,
    leafDepth: vegetationDepth(0.044),
    barkDepth: vegetationDepth(0.044),
  }
}
