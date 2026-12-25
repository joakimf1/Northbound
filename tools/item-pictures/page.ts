// The page tools/item-pictures.mjs opens: one picture after the other.
import { ACESFilmicToneMapping, WebGLRenderer } from 'three'
import { drawItem, lays } from '/src/items/picture-light.ts'
import { loadItemAssets, loadWarGear } from '/src/items/item-assets.ts'
import { itemModel } from '/src/items/item-models.ts'
import { registry } from '/src/items/kit.ts'
import { clothes } from './clothes.ts'
import { goods } from './goods.ts'

const cell = 256, columns = 8
await Promise.all([loadItemAssets(), loadWarGear()])
const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05
// Drawn larger and taken down, for clean edges.
renderer.setSize(cell * 3, cell * 3, false)

async function draw(name: string) {
  const good = goods[name] ?? clothes[name]
  if (good) {
    const { item, ...lay } = await good()
    drawItem(renderer, item, lay)
  } else {
    const model = itemModel(registry.get('northbound:' + name))
    if (!model) throw new Error('Nothing to picture: ' + name)
    drawItem(renderer, model, lays[name])
  }
  return renderer.domElement
}
const window_ = window as unknown as Record<string, unknown>
window_.picture = async (name: string) => (await draw(name)).toDataURL('image/png')
window_.sheet = async (of: 'pictures' | 'clothes') => {
  const names = of === 'clothes' ? Object.keys(clothes) : [...new Set([...registry.all().map((item) => item.id.split(':')[1]!), ...Object.keys(goods)])]
  const rows = Math.ceil(names.length / columns)
  const canvas = document.createElement('canvas')
  canvas.width = columns * cell
  canvas.height = rows * cell
  const paper = canvas.getContext('2d')!
  paper.imageSmoothingQuality = 'high'
  for (const [i, name] of names.entries()) paper.drawImage(await draw(name), (i % columns) * cell, Math.floor(i / columns) * cell, cell, cell)
  return { sheet: canvas.toDataURL('image/webp', 0.84), columns, rows, names }
}
window_.ready = true
