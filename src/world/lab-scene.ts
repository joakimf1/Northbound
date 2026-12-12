// Visible meshes for the character lab, built from the same layout as the
// collision world. A one-meter grid on every surface makes speed, stride and
// foot sliding easy to judge by eye.
import * as T from 'three'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { LabLayout, LabBlock, Surface } from './lab-layout.ts'

const tints: Record<Surface, number> = {
  ground: 0x8b9184,
  stone: 0x9a958c,
  timber: 0x8a6446,
  ramp: 0x7f8f97,
  blocker: 0xa0553c,
}

const GRID_METERS = 5

function gridTexture() {
  const size = 512
  const pixels = new Uint8Array(size * size * 4)
  const cell = size / GRID_METERS
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const major = x < 3 || y < 3
      const minor = x % cell < 1.5 || y % cell < 1.5
      const v = major ? 150 : minor ? 200 : 236
      pixels.set([v, v, v, 255], 4 * (y * size + x))
    }
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  return map
}

/** World-space planar UVs so the grid stays one meter on every face. */
function worldUVs(geometry: T.BufferGeometry) {
  const p = geometry.attributes.position!
  const n = geometry.attributes.normal!
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    const [u, v] =
      ay >= ax && ay >= az
        ? [p.getX(i), p.getZ(i)]
        : ax >= az
          ? [p.getZ(i), p.getY(i)]
          : [p.getX(i), p.getY(i)]
    uv[2 * i] = u / GRID_METERS
    uv[2 * i + 1] = v / GRID_METERS
  }
  geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return geometry
}

function blockGeometry(block: LabBlock) {
  if (block.shape === 'box') {
    return new T.BoxGeometry(...block.size)
      .translate(...block.center)
      .toNonIndexed()
  }
  const points: T.Vector3[] = []
  for (let i = 0; i < block.points.length; i += 3) {
    points.push(new T.Vector3().fromArray(block.points, i))
  }
  return new ConvexGeometry(points)
}

function sign(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const context = canvas.getContext('2d')!
  context.fillStyle = '#10212be0'
  context.fillRect(0, 0, 512, 128)
  context.fillStyle = '#fff5df'
  context.font = '56px Georgia, serif'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, 256, 66)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, fog: true }))
  sprite.scale.set(2, 0.5, 1)
  return sprite
}

export function createLabScene(layout: LabLayout) {
  const scene = new T.Scene()
  scene.background = new T.Color(0xb9c7cc)
  scene.fog = new T.Fog(0xb9c7cc, 40, 120)
  scene.add(new T.HemisphereLight(0xf2f0ea, 0x5d6a64, 1.5))
  const sun = new T.DirectionalLight(0xfff0d8, 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.02
  const box = sun.shadow.camera
  box.left = box.bottom = -18
  box.right = box.top = 18
  box.near = 1
  box.far = 80
  scene.add(sun, sun.target)
  const grid = gridTexture()
  const groups = new Map<Surface, T.BufferGeometry[]>()
  for (const block of layout.blocks) {
    const list = groups.get(block.surface) ?? []
    list.push(worldUVs(blockGeometry(block)))
    groups.set(block.surface, list)
  }
  for (const [surface, parts] of groups) {
    const mesh = new T.Mesh(
      mergeGeometries(parts),
      new T.MeshStandardMaterial({
        color: tints[surface],
        map: grid,
        roughness: 0.92,
      }),
    )
    mesh.name = 'lab:' + surface
    mesh.castShadow = surface !== 'ground'
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const labels: T.Sprite[] = []
  for (const { text, position } of layout.signs) {
    const label = sign(text)
    label.position.set(...position)
    labels.push(label)
    scene.add(label)
  }
  /** Hides labels near the camera so they never block the view. */
  function updateLabels(camera: T.Vector3) {
    for (const label of labels) {
      const dx = label.position.x - camera.x
      const dz = label.position.z - camera.z
      label.visible = dx * dx + dz * dz > 49
    }
  }
  /** Keeps the shadow frustum centered on the character. */
  function followSun(x: number, y: number, z: number) {
    sun.position.set(x + 14, y + 26, z + 10)
    sun.target.position.set(x, y, z)
  }
  followSun(0, 0, 0)
  return { scene, followSun, updateLabels }
}
