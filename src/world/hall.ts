import { hallFurnishings } from './hall-furnishings.ts'
// Ravnhavn's longhouse in the game: the Blender model (tools/longhouse_model.py)
// with the game's own wood finish, the baked hearth light on the inside, a
// glowing ember bed and one live point light that flickers with the fire.
// Placement and colliders come from hall-layout.ts.
import * as T from 'three'
import { Models } from '../assets/models.ts'
import { surface } from './grain.ts'
import { crafted } from './craft.ts'
import { footbridge, longhouse } from './longhouse.ts'
import { regionHeight } from './region.ts'
import { hall } from './hall-layout.ts'

/** Must match LIGHT_SCALE in tools/longhouse_model.py. */
const lightScale = 4
const modelUrl = '/assets/buildings/longhouse.glb'
const lightUrl = '/assets/buildings/longhouse-light.webp'

const models = new Models(
  new Map([
    [
      'longhouse',
      {
        url: modelUrl,
        metersPerUnit: 1,
        attribution: 'Northbound, made in Blender by tools/longhouse_model.py',
      },
    ],
  ]),
)

/** Wood grain with UVs in metres, as the settlement's own timber uses. */
function finish(lightMap?: T.Texture) {
  const { map, normalMap } = surface('wood')
  const scaled = (t: T.Texture) => {
    const c = t.clone()
    c.wrapS = c.wrapT = T.RepeatWrapping
    c.repeat.set(0.56, 0.56)
    return c
  }
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: scaled(map),
    normalMap: scaled(normalMap),
    normalScale: new T.Vector2(0.6, 0.6),
    roughness: 0.9,
  })
  if (lightMap) {
    material.lightMap = lightMap
    material.lightMapIntensity = lightScale
    // Under the roof the sky reaches in only through the doors: scale the
    // scene's ambient and hemisphere light before the baked hearth light is
    // added, so the fire, not the sky, lights the hall. Sun and lamps are
    // direct light and are untouched.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        'irradiance *= 0.38;\n#include <lights_fragment_maps>',
      )
    }
  }
  return material
}

export async function loadHall(scene: T.Scene) {
  const [{ root }, lightMap] = await Promise.all([
    models.instantiate('longhouse'),
    new T.TextureLoader().loadAsync(lightUrl),
  ])
  lightMap.channel = 1
  lightMap.colorSpace = T.SRGBColorSpace
  lightMap.flipY = false
  root.name = hall.id
  root.position.set(hall.x, hall.floor, hall.z)
  const inside = finish(lightMap)
  const embers = new T.MeshBasicMaterial({
    vertexColors: true,
    color: new T.Color(2.2, 1.4, 1),
  })
  root.traverse((node) => {
    if (!(node instanceof T.Mesh)) return
    if (node.name.includes('interior')) {
      node.material = inside
      node.receiveShadow = true
      node.castShadow = true
      // Not in the water reflection: it is under a roof.
      node.layers.set(1)
    } else if (node.name.includes('embers')) {
      node.material = embers
      node.layers.set(1)
    } else node.visible = false
  })
  // The outside and the bridge are built here, out of the village's timber.
  const name = hall.id + '/outside'
  root.add(crafted(815, (j) => longhouse(j, (x, z) => regionHeight(x + hall.x, z + hall.z) - hall.floor), { name, reach: 34 }))
  scene.add(crafted(816, (j) => footbridge(j, regionHeight), { name }))
  const fire = new T.PointLight(0xff9c50, 0, 11, 1.8)
  fire.position.set(0, 0.8, 0)
  root.add(fire, hallFurnishings())
  scene.add(root)
  let time = 0
  return {
    root,
    /** Call each frame with the player's position. */
    update(dt: number, x: number, z: number) {
      time += dt
      const flicker =
        0.82 +
        0.1 * Math.sin(time * 7.3) +
        0.06 * Math.sin(time * 13.1 + 1.7) +
        0.04 * Math.sin(time * 23.9)
      const near = Math.hypot(x - hall.x, z - hall.z) < 40
      fire.intensity = near ? 13 * flicker : 0
      inside.lightMapIntensity = lightScale * (0.85 + 0.15 * flicker)
      embers.color.setRGB(2.2 * flicker, 1.2 * flicker, 0.9)
    },
  }
}
