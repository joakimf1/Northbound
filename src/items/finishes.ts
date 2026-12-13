import { CanvasTexture, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { heldProps } from './ravnhavn-set.ts'

export const finishNames = ['Original', 'Fjord', 'Pine'] as const
export type Finish = typeof finishNames[number]
const supported = new Set([...heldProps.keys(), 'northbound:round-shield', 'northbound:hand-axe', 'northbound:seax'])
const choices = new Map<string, Finish>()
const key = 'northbound.finish.v1.'

export function finishFor(id: string) {
  if (!supported.has(id)) return
  if (!choices.has(id)) {
    let saved: string | null = null
    try { saved = localStorage.getItem(key + id) } catch { /* session only */ }
    choices.set(id, finishNames.find(name => name === saved) ?? 'Original')
  }
  return choices.get(id)
}

export function cycleFinish(id: string) {
  const current = finishFor(id)
  if (!current) return
  const next = finishNames[(finishNames.indexOf(current) + 1) % finishNames.length]!
  choices.set(id, next)
  try { localStorage.setItem(key + id, next) } catch { /* session only */ }
  return next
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
  const blue = finish === 'Fjord'
  const name = base.name
  const wood = /ash|wood|shield_back/i.test(name)
  const face = name === 'shield_face'
  const wrap = /Oxblood|leather/.test(name)
  const accent = /gold|brass/i.test(name)
  if (base.map && (face || wood || wrap || name === 'Storm iron' || accent)) {
    const image = base.map.image as ImageBitmap
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const pixels = data.data
    const dark = blue ? [30, 77, 113] : [35, 83, 61]
    const light = blue ? [219, 208, 176] : [217, 157, 68]
    const timber = blue ? [91, 57, 42] : [183, 132, 74]
    const metal = blue ? [143, 162, 178] : [125, 115, 104]
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = 4 * (y * canvas.width + x)
        const u = x / canvas.width, v = y / canvas.height
        let shade = pixels[i]! / (face ? 165 : wood ? 125 : wrap ? 94 : accent ? 220 : 143)
        let colour = metal
        if (face) {
          const r = Math.hypot(u - .5, v - .5)
          const a = Math.atan2(v - .5, u - .5)
          const motif = blue ? Math.cos(4 * a + 8 * r) > .25 : r < .29 + .09 * Math.cos(8 * a)
          colour = (r > .425 && r < .446) || (r < .4 && motif) ? light : dark
        } else if (wood) {
          shade *= .95 + .11 * Math.sin(95 * u + 3 * Math.sin(v * 9 + u * 13))
          colour = timber
        } else if (wrap) {
          colour = Math.cos(38 * u + (blue ? 1 : -1) * 12 * v) > .88 ? light : dark
        } else if (accent) colour = light
        else if (Math.abs(v - .25) < .04 && Math.cos(50 * u + 20 * v) > 0) colour = light
        for (let c = 0; c < 3; c++) pixels[i + c] = colour[c]! * shade
      }
    }
    ctx.putImageData(data, 0, 0)
    mat.map = new CanvasTexture(canvas)
    mat.map.flipY = base.map.flipY
    mat.map.colorSpace = base.map.colorSpace
    mat.map.wrapS = base.map.wrapS
    mat.map.wrapT = base.map.wrapT
  } else mat.color.multiplyScalar(blue ? .72 : .89)
  originals.set(mat, base)
  cached.set(finish, mat)
  variants.set(base, cached)
  return mat
}

export function applyFinish(root: Object3D, finish: Finish) {
  root.traverse(node => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial)
      node.material = painted(node.material, finish)
  })
}
