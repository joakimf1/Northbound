import * as T from 'three'
import { cover } from './seasons.ts'
import type { Species } from './grove.ts'
import { band, cutoff, farSwitch } from './tree-lod.ts'
import { crownShader, seasonShader } from './vegetation-wind.ts'

// Trees past the range of the modelled ones: one upright card each, turned
// to the viewer, with a picture taken of the real tree at start-up so the
// two agree in shape and colour. Two triangles a tree lets the forest run
// over the hills to the haze.

/** Card picture: the tree is 1 high and stands at the bottom centre. */
const width = 0.72,
  height = 1.08

/** Values per card: x, y, z, size and species (0 spruce, 1 birch). */
export const cardStride = 5

function portraits(renderer: T.WebGLRenderer, species: readonly Species[]) {
  const w = 256,
    h = 384
  const target = new T.WebGLRenderTarget(w * species.length, h, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    anisotropy: 2,
  })
  const camera = new T.OrthographicCamera(-width / 2, width / 2, height, 0, 0.1, 10)
  camera.position.z = 5
  const before = renderer.getRenderTarget(),
    colour = renderer.getClearColor(new T.Color()),
    alpha = renderer.getClearAlpha(),
    shadows = renderer.shadowMap.enabled
  renderer.shadowMap.enabled = false
  renderer.setClearColor(0, 0)
  target.scissorTest = true
  species.forEach(({ crown, stem, leaves, bark }, i) => {
    const scene = new T.Scene()
    // Sky above and ground below, so the tiers keep their own shading.
    scene.add(new T.HemisphereLight(0xffffff, 0x6b6b6b, Math.PI))
    const owned: T.Material[] = []
    for (const [geometry, look] of [[crown[0], leaves], [stem[0], bark]] as const) {
      const { map, alphaTest, color } = look as T.MeshLambertMaterial
      const material = new T.MeshLambertMaterial({
        map,
        alphaTest,
        color,
        vertexColors: !!geometry.attributes.color,
        side: T.DoubleSide,
      })
      owned.push(material)
      const mesh = new T.Mesh(geometry, material)
      mesh.rotation.y = 0.4
      scene.add(mesh)
    }
    target.viewport.set(i * w, 0, w, h)
    target.scissor.set(i * w, 0, w, h)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    for (const material of owned) material.dispose()
  })
  target.viewport.set(0, 0, w * species.length, h)
  target.scissorTest = false
  renderer.setRenderTarget(before)
  renderer.setClearColor(colour, alpha)
  renderer.shadowMap.enabled = shadows
  return target.texture
}

/** The same kinds of tree have their picture taken once, for every land they
 * grow in. */
const taken = new WeakMap<readonly Species[], T.Texture>()
function pictures(renderer: T.WebGLRenderer, species: readonly Species[]) {
  const map = taken.get(species) ?? portraits(renderer, species)
  taken.set(species, map)
  return map
}

export function treeCards(renderer: T.WebGLRenderer, species: readonly Species[], capacity: number) {
  const plane = new T.PlaneGeometry(width, height).translate(0, height / 2, 0)
  const geometry = new T.InstancedBufferGeometry()
  geometry.index = plane.index
  for (const name of ['position', 'uv', 'normal'])
    geometry.setAttribute(name, plane.getAttribute(name))
  const data = new T.InstancedInterleavedBuffer(
    new Float32Array(capacity * cardStride),
    cardStride,
  ).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('spot', new T.InterleavedBufferAttribute(data, 4, 0))
  geometry.setAttribute('kind', new T.InterleavedBufferAttribute(data, 1, 4))
  geometry.instanceCount = 0
  const viewer = { value: new T.Vector2() }
  const material = new T.MeshLambertMaterial({
    map: pictures(renderer, species),
    alphaTest: 0.32,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { cover, viewer })
    shader.vertexShader =
      `attribute vec4 spot; attribute float kind; uniform vec2 viewer;
       varying float species, crown, treeTint, keep;
      ` +
      shader.vertexShader
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
           vMapUv.x = (vMapUv.x + kind) / ${species.length.toFixed(1)};`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec3 toEye = cameraPosition - spot.xyz;
           toEye = normalize(vec3(toEye.x, 0., toEye.z));
           vec3 aside = vec3(toEye.z, 0., -toEye.x);
           // Round crown: lit on the sun's side, dark on the other.
           vec3 objectNormal = normalize(aside*position.x*2.6 + toEye*.55 + vec3(0.,.35+.5*position.y,0.));`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = spot.xyz + (aside*position.x + vec3(0.,position.y,0.))*spot.w;
           species = kind;
           crown = smoothstep(.19, .97, position.y);
           treeTint = fract(dot(spot.xz, vec2(.137,.291)));
           // Takes over from the modelled tree across the band in tree-lod.ts.
           keep = smoothstep(${(farSwitch - band).toFixed(1)}, ${cutoff.toFixed(1)}, distance(spot.xz, viewer));
           if (keep <= 0.) transformed = spot.xyz;`,
        )
    shader.fragmentShader =
      `uniform vec3 cover; varying float species, crown, treeTint, keep;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          // Transparent black around the picture filters as premultiplied.
          `vec4 card = texture2D(map, vMapUv);
           diffuseColor.rgb *= card.rgb / max(card.a, .02);
           diffuseColor.a = card.a;
           if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < 1.-keep) discard;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           if (species < .5) { ${crownShader} }
           ${seasonShader('mix(.13,.89,species)')}`,
        )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.renderOrder = 2
  mesh.name = 'forest:cards'
  mesh.frustumCulled = false
  return {
    mesh,
    viewer: viewer.value,
    /** Replaces the cards with the given lists, in order, up to capacity. */
    fill(lists: Iterable<Float32Array>) {
      const array = data.array as Float32Array
      let at = 0
      for (const list of lists) {
        const room = array.length - at
        if (room <= 0) break
        array.set(list.length > room ? list.subarray(0, room) : list, at)
        at += Math.min(room, list.length)
      }
      geometry.instanceCount = at / cardStride
      data.clearUpdateRanges()
      data.addUpdateRange(0, at)
      data.needsUpdate = true
    },
  }
}
