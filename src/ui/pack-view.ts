// The traveller in the inventory: his live figure in what he has on, before
// a night sky, turned by dragging. Also pictures of what the sheet does not
// have: his own clothes in their dye, and arms in another finish.
import {
  ACESFilmicToneMapping, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  Scene, WebGLRenderer, type MeshStandardMaterial, type Object3D, type SkinnedMesh,
} from 'three'
import type { ItemDefinition } from '../items/definitions.ts'
import { applyFinish } from '../items/finishes.ts'
import { itemModel } from '../items/item-models.ts'
import type { Finish } from '../items/palettes.ts'
import { drawItem, lays, room } from '../items/picture-light.ts'
import { embers, sky } from './pack-sky.ts'

/** Metres: the top of his head, and how much of him shows at least. */
const crown = 1.86, shown = 1.46, away = 5.2
const facing = 0.3

export type Clothes = 'tunic' | 'boots'
/** What of his own skin a picture of his clothes takes, where it was modelled. */
const worn: Record<Clothes, { takes: (x: number, y: number) => boolean; nearer: number; turn: [number, number, number] }> = {
  tunic: { takes: (x, y) => y > 0.6 && y < 1.535 && x < 0.63, nearer: 0, turn: [0, 0, 0] },
  boots: { takes: (_, y) => y < 0.47, nearer: 0.05, turn: [8, 24, 0] },
}

export function packView(root: Object3D, model?: Object3D) {
  const canvas = document.createElement('canvas')
  canvas.className = 'pack-portrait'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'Traveller in current equipment')
  let renderer: WebGLRenderer | undefined
  const night = sky(), sheet = new PlaneGeometry(2, 2)
  const back = new Scene(), before = new Scene()
  back.add(new Mesh(sheet, night))
  before.add(new Mesh(sheet, embers(night)))
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const camera = new PerspectiveCamera(16, 1, 0.5, 20)
  camera.layers.enableAll()
  // He stays where he is in the world; this only lends him its light.
  const front = new Scene()
  front.matrixWorldAutoUpdate = false
  const lamps = new Group()
  const key = new DirectionalLight(0xfff0de, 2.3), rim = new DirectionalLight(0x9fe6da, 2.7), other = new DirectionalLight(0x7fb2d8, 1.5), fire = new DirectionalLight(0xff8136, 0.9)
  key.position.set(-1.7, 1.9, 3)
  rim.position.set(2.6, 1.7, -2.4)
  other.position.set(-3, 1.2, -1.6)
  fire.position.set(0.3, -2.4, 1.6)
  for (const light of [key, rim, other, fire]) lamps.add(light, light.target)
  lamps.add(new HemisphereLight(0x9fc4cc, 0x2c1d14, 0.55))
  front.add(lamps)

  let yaw = facing, turning = 0, began = 0, last = 0
  let place = { middle: 0, top: 0, wide: 1 }, middle: number | undefined
  let bare = false, alone = false
  const size = { w: 0, h: 0 }
  // A slow machine draws it coarser.
  let share = 1, slow = 0

  function draw(now: number) {
    if (!renderer) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    slow = Math.max(0, slow + (dt > 0.045 ? 1 : -0.5))
    const coarser = slow > 14 && share > 0.35
    if (coarser || w !== size.w || h !== size.h) {
      if (coarser) share *= 0.75
      slow = 0
      Object.assign(size, { w, h })
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(4.2e6 / (w * h))) * share)
      renderer.setSize(w, h, false)
    }
    // He slides aside for the bag, and turns on a little when let go.
    middle = middle === undefined ? place.middle : middle + (place.middle - middle) * (1 - Math.exp(-dt * 9))
    yaw += turning * dt
    turning *= Math.exp(-dt * 5)
    const { uniforms } = night
    uniforms.size!.value.set(w, h)
    uniforms.ratio!.value = renderer.getPixelRatio()
    uniforms.time!.value = (now - began) / 1000 + 40
    uniforms.middle!.value.set(middle, h * 0.47)
    uniforms.bar!.value = place.top
    renderer.autoClear = false
    renderer.render(back, flat)

    if (alone) return renderer.render(before, flat)
    root.updateWorldMatrix(true, true)
    const high = Math.max(shown, (0.86 * h) / Math.max(1, place.wide)), over = (place.top + h * 0.035) / h
    const level = crown + over * high - high / 2
    camera.fov = (2 * Math.atan(high / 2 / away) * 180) / Math.PI
    camera.aspect = w / h
    camera.setViewOffset(w, h, w / 2 - middle, 0, w, h)
    camera.position.set(Math.sin(yaw) * away, level, -Math.cos(yaw) * away).applyMatrix4(root.matrixWorld)
    lamps.position.setFromMatrixPosition(root.matrixWorld)
    camera.up.set(0, 1, 0)
    camera.lookAt(lamps.position.x, lamps.position.y + level, lamps.position.z)
    lamps.rotation.y = Math.atan2(camera.position.x - lamps.position.x, camera.position.z - lamps.position.z)
    lamps.updateMatrixWorld(true)
    front.environmentRotation.y = -lamps.rotation.y
    const off: Object3D[] = []
    if (bare) root.traverse((node) => { if (node.visible && /^(gear|carry):/.test(node.name)) off.push(node) })
    for (const node of off) node.visible = false
    front.children.push(root)
    try {
      renderer.clearDepth()
      renderer.render(front, camera)
    } finally {
      front.children.pop()
      for (const node of off) node.visible = true
    }
    renderer.render(before, flat)
  }

  // A second, small renderer keeps the big one's size.
  let small: WebGLRenderer | undefined
  const kept = new Map<string, HTMLCanvasElement>()
  function pictureOf(id: string, make: () => void) {
    let picture = kept.get(id)
    if (!picture) {
      if (!small) {
        small = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
        small.toneMapping = ACESFilmicToneMapping
        small.toneMappingExposure = 1.05
        small.setSize(512, 512, false)
      }
      make()
      picture = document.createElement('canvas')
      picture.width = picture.height = 256
      const paper = picture.getContext('2d')!
      paper.imageSmoothingQuality = 'high'
      paper.drawImage(small.domElement, 0, 0, 256, 256)
      kept.set(id, picture)
    }
    const copy = document.createElement('canvas')
    copy.width = copy.height = 256
    copy.className = 'picture'
    copy.setAttribute('aria-hidden', 'true')
    copy.getContext('2d')!.drawImage(picture, 0, 0)
    return copy
  }

  return {
    canvas,
    show() {
      if (!renderer) {
        renderer = new WebGLRenderer({ canvas, antialias: true })
        renderer.toneMapping = ACESFilmicToneMapping
        front.environment = room(renderer)
        front.environmentIntensity = 0.28
      }
      yaw = facing
      turning = 0
      middle = undefined
      began = last = performance.now()
      renderer.setAnimationLoop(draw)
    },
    hide() {
      renderer?.setAnimationLoop(null)
    },
    /** CSS pixels: the middle and the width of his place, and the bar above. */
    stand(where: { middle: number; top: number; wide: number }) {
      place = where
    },
    turn(by: number) {
      yaw -= by
      turning = 0
    },
    /** Let go while turning, radians a second. */
    release(speed: number) {
      turning = -Math.max(-4, Math.min(4, speed))
    },
    /** Only the sky, while he is looked at elsewhere. */
    set alone(on: boolean) {
      alone = on
    },
    get bare() {
      return bare
    },
    set bare(on) {
      bare = on
    },
    /** An item in a finish of its own, drawn from its model. */
    finished(item: Readonly<ItemDefinition>, finish: Finish) {
      const node = itemModel(item)
      if (!node) return
      return pictureOf(item.id + finish, () => {
        applyFinish(node, finish)
        drawItem(small!, node, lays[item.id.split(':')[1]!])
      })
    },
    /** What he came in, in the dye he has chosen. */
    clothes(kind: Clothes, dye: string) {
      const skin = model?.getObjectByName('char1') as SkinnedMesh | undefined
      if (!skin?.isSkinnedMesh || !skin.geometry.index) return
      return pictureOf(kind + dye, () => {
        const { takes, nearer, turn } = worn[kind], g = skin.geometry.clone(), index = g.index!, at = g.getAttribute('position')
        const heads = /(Head|headfront|LeftHand|RightHand)$/, bones = skin.skeleton.bones
        const good = (i: number) => {
          let other = 0
          for (let k = 0; k < 4; k++) if (heads.test(bones[g.getAttribute('skinIndex').getComponent(i, k)]!.name)) other += g.getAttribute('skinWeight').getComponent(i, k)
          return other < 0.45 && takes(Math.abs(at.getX(i)), at.getY(i))
        }
        const keeps = Array.from({ length: at.count }, (_, i) => good(i)), faces: number[] = []
        for (let i = 0; i < index.count; i += 3) {
          const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
          if (corners.every((c) => keeps[c])) faces.push(...corners)
        }
        g.setIndex(faces)
        // The size of the picture counts only what is left.
        const cut = g.toNonIndexed(), p = cut.getAttribute('position')
        for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * nearer)
        const dyed = skin.material as MeshStandardMaterial, material = dyed.clone()
        material.onBeforeCompile = dyed.onBeforeCompile
        material.customProgramCacheKey = () => 'clothes' + dyed.customProgramCacheKey()
        material.side = DoubleSide
        drawItem(small!, new Mesh(cut, material), { turn })
        for (const old of [g, cut, material]) old.dispose()
      })
    },
  }
}
export type PackView = ReturnType<typeof packView>
