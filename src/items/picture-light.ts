// How an item is lit and laid for its picture, shared by the sheet of
// pictures (tools/item-pictures.mjs) and by items in another finish, which
// the inventory renders from the model itself.
import {
  Box3, DirectionalLight, Euler, Group, OrthographicCamera, PMREMGenerator, Quaternion, Scene, Vector3,
  type Object3D, type Texture, type WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export interface Lay {
  /** Degrees; the camera looks along −z, y is up. */
  turn?: [number, number, number]
  /** Then turned in the picture, anticlockwise. */
  tilt?: number
  /** 1 fills the picture. */
  zoom?: number
  /** Where the middle of the picture is, in halves of the item's own size. */
  at?: [number, number]
}

const shield: Lay = { turn: [4, 68, 0], zoom: 0.96 }, helmet: Lay = { turn: [8, -32, 0] }
const longHaft: Lay = { turn: [0, -72, 0], tilt: -45 }
/** By the item's name without its namespace. */
export const lays: Record<string, Lay> = {
  seax: { turn: [0, -80, 0], tilt: -45, zoom: 0.95 },
  sword: { turn: [0, -80, 0], tilt: -45, zoom: 1.02 },
  'hand-axe': longHaft,
  'broad-axe': longHaft,
  'bearded-axe': longHaft,
  ravenbite: longHaft,
  'dane-axe': { ...longHaft, zoom: 1.5, at: [0.36, 0.36] },
  spear: { ...longHaft, zoom: 1.9, at: [0.5, 0.5] },
  'hunting-spear': { ...longHaft, zoom: 1.9, at: [0.5, 0.5] },
  javelin: { ...longHaft, zoom: 1.6, at: [0.4, 0.4] },
  'round-shield': shield,
  'hide-targe': shield,
  'ship-shield': shield,
  'battered-shield': shield,
  'gilded-shield': shield,
  'iron-bound-shield': shield,
  'fur-hat': helmet,
  'leather-cap': helmet,
  'mail-coif': helmet,
  'nasal-helmet': helmet,
  'spectacle-helmet': helmet,
  'crested-helmet': helmet,
  'leather-bracers': { turn: [180, 180, 0] },
  'splinted-bracers': { turn: [180, 180, 0] },
  'splinted-greaves': { turn: [180, 0, 0] },
  'hunting-bow': { turn: [0, 90, 0], tilt: -38, zoom: 1.02 },
}

const surroundings = new WeakMap<WebGLRenderer, Texture>()
export function room(renderer: WebGLRenderer) {
  let texture = surroundings.get(renderer)
  if (!texture) {
    const maker = new PMREMGenerator(renderer)
    texture = maker.fromScene(new RoomEnvironment(), 0.03).texture
    maker.dispose()
    surroundings.set(renderer, texture)
  }
  return texture
}

/** Draws `item` into the renderer's canvas, on nothing. */
export function drawItem(renderer: WebGLRenderer, item: Object3D, lay: Lay = {}) {
  const scene = new Scene()
  scene.environment = room(renderer)
  scene.environmentIntensity = 0.3
  const key = new DirectionalLight(0xffe0bd, 2.5), rim = new DirectionalLight(0x9fd6e6, 2), low = new DirectionalLight(0xffc794, 0.5)
  key.position.set(-2.2, 3, 3.4)
  rim.position.set(3, 1.6, -2.2)
  low.position.set(0.5, -3, 2)
  scene.add(key, rim, low)
  const turned = new Group(), tilted = new Group()
  const [x, y, z] = (lay.turn ?? [0, 0, 0]).map((v) => (v * Math.PI) / 180) as [number, number, number]
  turned.quaternion.setFromEuler(new Euler(x, y, z))
  tilted.quaternion.copy(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), ((lay.tilt ?? 0) * Math.PI) / 180))
  turned.add(item)
  tilted.add(turned)
  scene.add(tilted)
  scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(tilted, true)
  const size = box.getSize(new Vector3()), middle = box.getCenter(new Vector3())
  const half = (Math.max(size.x, size.y) / 2) * 1.12 / (lay.zoom ?? 1)
  const [right, up] = lay.at ?? [0, 0]
  const camera = new OrthographicCamera(-half, half, half, -half, 0.01, 50)
  camera.position.set(middle.x + (right * size.x) / 2, middle.y + (up * size.y) / 2, box.max.z + 5)
  renderer.setClearColor(0, 0)
  renderer.render(scene, camera)
  item.removeFromParent()
}
