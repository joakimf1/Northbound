import { CanvasTexture, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { supportsFinish } from './ravnhavn-set.ts'
import { finishNames, palettes, type Finish, type Pattern } from './palettes.ts'

export function finishFor(id: string, variant?: string) {
  if (!supportsFinish(id)) return
  // Older saves used a browser preference per model.
  if (!variant) {
    try { variant = localStorage.getItem('northbound.finish.v1.' + id) ?? undefined }
    catch { /* storage unavailable */ }
  }
  return finishNames.find(name => name === variant) ?? 'Original'
}

function rgb(hex: string) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
}

// Polar designs inside a shared double rim.
function ornament(pattern: Pattern, r: number, a: number) {
  if (r > .4) return (r > .411 && r < .421) || (r > .44 && r < .454)
  switch (pattern) {
    case 'Fjord': return Math.cos(4*a + 8*r) > .25
    case 'Pine': return r < .29 + .09*Math.cos(8*a)
    case 'Ember': return Math.sin(6*a - 14*r) > .1
    case 'Frost': return Math.abs(Math.sin(3*a)) < .18 || Math.abs(r-.31) < .012
    case 'Raven': return Math.cos(2*a + 5*r) > .1 || Math.abs(r-.37) < .01
    case 'Heather': return Math.abs(r-.27-.07*Math.sin(5*a)) < .036
    case 'Birch': return Math.abs(Math.cos(2*a)) < .33 || r < .2
    case 'Tide': return Math.cos(3*a + 21*r) > .15
    case 'Sun': return r < .22 || Math.sin(14*a) > .32
    case 'Moss': return Math.abs(r-.27) + .1*Math.abs(Math.sin(4*a)) < .1
    case 'Storm': return Math.sin(5*a + 4*Math.abs(4*r-1)) > .2
    case 'Madder': return (Math.cos(4*a) > 0) !== (r > .28)
    case 'Copper': return Math.abs(Math.sin(32*r + 1.4*Math.sin(8*a))) < .5
    case 'Midnight': return Math.abs(r-.28-.085*Math.cos(8*a)) < .022 || r < .17
  }
}

const brightness = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b
/**
 * How light a painted pixel is beside the nearest of the paints that the board
 * was made with (`paints` on the material): its wear and grain, whatever paint
 * goes over it.
 */
function worn(r: number, g: number, b: number, paints: readonly (readonly number[])[]) {
  let near = Infinity, shade = 1
  for (const [x, y, z] of paints as readonly [number, number, number][]) {
    const off = (r - x) ** 2 + (g - y) ** 2 + (b - z) ** 2
    if (off < near) [near, shade] = [off, brightness(r, g, b) / brightness(x, y, z)]
  }
  return Math.min(1.5, shade)
}

// Retain original UVs, wear, normals and roughness. One colour map per
// material and finish, shared across residents even when their rigs differ.
const originals = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>()
const variants = new WeakMap<MeshStandardMaterial, Map<Finish, MeshStandardMaterial>>()

function painted(source: MeshStandardMaterial, finish: Finish) {
  const base = originals.get(source) ?? source
  if (finish === 'Original') return base
  const cached = variants.get(base) ?? new Map<Finish, MeshStandardMaterial>()
  const existing = cached.get(finish)
  if (existing) return existing
  const mat = base.clone()
  const palette = palettes[finish]
  const wear = palette[4]
  const index = finishNames.indexOf(finish)
  mat.roughness = Math.min(1, base.roughness + wear * .24)
  const name = base.name
  const wood = /ash|wood|shield_back/i.test(name)
  const face = name === 'shield_face'
  const wrap = /Oxblood|leather/.test(name)
  const accent = /gold|brass/i.test(name)
  const paints = face ? base.userData.paints as number[][] | undefined : undefined
  if (base.map && (face || wood || wrap || name === 'Storm iron' || /steel|iron/.test(name) || accent)) {
    const image = base.map.image as ImageBitmap
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const pixels = data.data
    const dark = rgb(palette[0])
    const light = rgb(palette[1])
    const timber = rgb(palette[2])
    const metal = rgb(palette[3])
    // Stable flecks and scuffs, independent of the simulation RNG.
    let seed = index * 7919
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = 4 * (y * canvas.width + x)
        const u = x / canvas.width, v = y / canvas.height
        let shade = paints ? worn(pixels[i]!, pixels[i+1]!, pixels[i+2]!, paints)
          : pixels[i]! / (face ? (pixels[i+1]! > 85 ? 184 : 117) : wood ? 125 : wrap ? 94 : accent ? 220 : 143)
        let colour = metal
        if (face) {
          const r = Math.hypot(u - .5, v - .5)
          const a = Math.atan2(v - .5, u - .5)
          colour = ornament(finish, r, a) ? light : dark
        } else if (wood) {
          shade *= .95 + .11 * Math.sin((80 + index*3)*u + 3*Math.sin(v*9 + u*13))
          const braid = Math.cos(38*u + (index%2 ? 1 : -1)*16*v)
          colour = Math.abs(v-.74) < .048 ? (braid > .4 ? light : dark) : timber
        } else if (wrap) {
          colour = Math.cos((3 + index%5)*2*Math.PI*u + (index%2 ? 1 : -1)*12*v) > .78 ? light : dark
        } else if (accent) colour = light
        else if (Math.abs(v-.25) < .04 && Math.cos((25 + 5*index)*u + 20*v) > 0) colour = light
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        const scuff = Math.sin(137*u + 8*Math.sin(37*v + index)) * Math.cos(72*v + index)
        if (seed / 4294967296 < wear * (.12 + Math.max(0, scuff-.5))) {
          if (face || wood) colour = timber
          shade *= .68 + .6 * (seed % 113) / 113
        }
        for (let c = 0; c < 3; c++) pixels[i + c] = colour[c]! * shade
      }
    }
    ctx.putImageData(data, 0, 0)
    mat.map = new CanvasTexture(canvas)
    mat.map.flipY = base.map.flipY
    mat.map.colorSpace = base.map.colorSpace
    mat.map.wrapS = base.map.wrapS
    mat.map.wrapT = base.map.wrapT
  } else if (wood || wrap || accent) {
    mat.color.set(wood ? palette[2] : wrap ? palette[0] : palette[1]).multiplyScalar(1-wear)
  } else mat.color.multiplyScalar(1 - wear)
  originals.set(mat, base)
  cached.set(finish, mat)
  variants.set(base, cached)
  return mat
}

export function applyFinish(root: Object3D, finish: Finish) {
  function paint(node: Object3D) {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial)
      node.material = painted(node.material, finish)
  }
  root.traverse(paint)
  const sheath = root.userData.sheath as Object3D | undefined
  sheath?.traverse(paint)
}
