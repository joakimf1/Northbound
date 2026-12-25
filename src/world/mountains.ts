import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cover } from './seasons.ts'
import * as T from 'three'
import { detail } from '../core/quality.ts'
import { n, smooth, random } from './cove.ts'
import { surface } from './grain.ts'

// Eroded massifs in metres. Each patch has its own footprint and relief,
// including its far slopes, so silhouettes separate when traversing the shore.
export function mountainHeight(
  x: number,
  z: number,
  peak: number,
  seed: number,
) {
  const fold = n(x * 3 + seed, z * 3)
  const u = x + 0.14 * fold,
    v = z + 0.16 * n(x * 2, z * 2 + seed)
  // Tilt the spine independently for each massif. A shorter neighbouring
  // summit shares the saddle, while drainage cuts across both flanks.
  const axis = seed * .71
  const along = u*Math.cos(axis) + v*Math.sin(axis)
  const across = v*Math.cos(axis) - u*Math.sin(axis)
  const spur = .33 + .12*Math.sin(seed)
  const main = Math.hypot(along*.88, across*1.12)
  const shoulder = Math.hypot((along-spur)*1.12, (across+.12)*1.24) + .17
  const r = Math.min(main, shoulder)
  const cut = 1 - smooth(Math.abs(n(along*6+seed,across*2.3))/.23)
  const gullies = cut*smooth(r/.29)*.102
  let ridge = 0
  for (let k = 4; k <= 128; k *= 2)
    ridge += ((0.48 - Math.abs(n(u * k + seed, v * k))) * 1.22) / k
  return (
    peak *
      ((1 - r + ridge + 0.08 * fold - gullies) * smooth((1 - Math.hypot(x, z)) / 0.32)) -
    3
  )
}
let profile: T.CanvasTexture | undefined
/** A spruce seen from the side, drawn once for every skyline. */
function boughs() {
  if (profile) return profile
  const rng = random(782)
  const image = document.createElement('canvas')
  image.width = 96
  image.height = 192
  const ctx = image.getContext('2d')!
  ctx.fillStyle = '#ddd'
  ctx.fillRect(46, 3, 4, 189)
  for (let i=0;i<45;i++) {
    const y=3+i*3.66
    const w=(.17+.83*Math.pow(y/168,.8))*(27+19*rng())
    for (const side of [-1,1]) {
      const x=48+side*w
      const tip=y+6+12*rng()
      const light=185+Math.floor(70*rng())
      ctx.fillStyle='rgb('+light+','+light+','+light+')'
      ctx.beginPath()
      ctx.moveTo(48,y-3)
      ctx.lineTo(x,tip)
      ctx.lineTo(48,y+10)
      ctx.fill()
      ctx.strokeStyle=ctx.fillStyle
      ctx.lineWidth=2
      for(let j=0;j<9;j++){
        const t=j/9
        const u=48+side*w*t, v=y+(tip-y)*t
        ctx.beginPath()
        ctx.moveTo(u,v)
        ctx.lineTo(u+side*4,v+2+9*rng())
        ctx.stroke()
      }
    }
  }
  return (profile = new T.CanvasTexture(image))
}
// Cross two spruce profiles at the tree axis. At this range the cutout
// preserves the broken silhouette of the boughs without drawing every twig.
function skylineTrees() {
  const panel=new T.PlaneGeometry(2,1).translate(0,.5,0)
  const cross=mergeGeometries([panel,panel.clone().rotateY(Math.PI/2)])!
  // Light the cards as the crown of a tree, not as two flat boards.
  const normal=cross.attributes.normal!
  for(let i=0;i<normal.count;i++) normal.setXYZ(i,0,1,0)
  const material=new T.MeshLambertMaterial({map:boughs(),alphaTest:.38,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.uniforms.cover=cover
    shader.fragmentShader='uniform vec3 cover;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal*=faceDirection;')
      .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.48,.54)+diffuseColor.rgb*.4,cover.z*.62);`)
  }
  return new T.InstancedMesh(cross,material,6000)
}

// Rock, snow and forest are placed per pixel from height and slope, broken up
// by the shared rock grain, so the faces keep their detail between vertices
// and take the real sun: long shadows of relief at dawn, alpenglow at dusk.
// The rippled reflection gets a plain version without the rock grain.
let packed: T.DataTexture | undefined
/** Relief in red and green and grain in blue: one lookup for both. */
function rockRelief() {
  if (packed) return packed
  const { map, normalMap } = surface('rock')
  const grain = map.image.data as Uint8Array, data = new Uint8Array(normalMap.image.data as Uint8Array)
  for (let i = 0; i < data.length; i += 4) data[i + 2] = grain[i]!
  packed = new T.DataTexture(data, map.image.width, map.image.height)
  packed.wrapS = packed.wrapT = T.RepeatWrapping
  packed.generateMipmaps = true
  packed.minFilter = T.LinearMipmapLinearFilter
  packed.magFilter = T.LinearFilter
  packed.needsUpdate = true
  return packed
}
/** The traveller's own height, in the skyline's units. Woods and heath climb
 * with it, or the hills behind the inland settlements would be bare. */
const inland = { value: 0 }
type Finish = 'full' | 'light' | 'plain'
function massif(finish: Finish) {
  const plain = finish === 'plain'
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.uniforms.cover = cover
    shader.uniforms.inland = inland
    if (!plain) shader.uniforms.relief = { value: rockRelief() }
    shader.vertexShader = 'varying vec3 rockAt, rockUp;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       rockAt = position; rockUp = normal;`)
    shader.fragmentShader = `
      varying vec3 rockAt, rockUp;
      uniform vec3 cover; uniform float inland;${plain ? '' : ' uniform sampler2D relief;'}
      vec3 axes;
      // Relief in xyz and grain in w, from three sides.
      vec4 rockFace(float s){
        ${plain ? 'return vec4(0.,0.,0.,.7);' : finish === 'light' ? `
        // Only the side the face looks to.
        vec3 p = rockAt*s, most = step(max(axes.yzx,axes.zxy),axes);
        vec3 a = texture2D(relief,most.x>.5 ? p.zy : most.y>.5 ? p.xz : p.xy).rgb;
        vec2 t = a.rg*2.-1.;
        return vec4(most.x>.5 ? vec3(0.,t.y,t.x) : most.y>.5 ? vec3(t.x,0.,t.y) : vec3(t,0.),a.b);` : `
        vec3 p = rockAt*s;
        vec3 a = texture2D(relief,p.zy).rgb, b = texture2D(relief,p.xz).rgb, c = texture2D(relief,p.xy).rgb;
        float g = dot(vec3(a.b,b.b,c.b),axes);
        a = a*2.-1.; b = b*2.-1.; c = c*2.-1.;
        return vec4(vec3(0.,a.y,a.x)*axes.x+vec3(b.x,0.,b.y)*axes.y+vec3(c.xy,0.)*axes.z,g);`}
      }
      vec3 rockNormal;
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 up = normalize(rockUp);
        axes = pow(abs(up),vec3(4.)); axes /= axes.x+axes.y+axes.z;
        vec4 broad = rockFace(.0047), fine = rockFace(.019);
        float wide = broad.w-.7, close = fine.w-.7;
        rockNormal = normalize(up + broad.xyz*1.1 + fine.xyz*.85);
        float slope = up.y + wide*.5 + close*.35;
        float high = rockAt.y + wide*58. + close*22.;
        // Bedding shows on the steep faces as darker, level bands.
        float bed = .5+.5*sin(rockAt.y*.92+wide*17.+rockAt.x*.05);
        vec3 rock = diffuseColor.rgb*(.78+.9*close+.55*wide)*(1.-.24*bed*(1.-smoothstep(.45,.8,up.y)));
        float above = high-inland;
        // Single crowns, and gullies where the wood runs up or gives out.
        float crowns = ${plain ? '.6' : 'texture2D(relief,vec2(rockAt.x+rockAt.z*.6,rockAt.y*1.7+rockAt.z*.4)*.083).b'};
        float hold = slope+(crowns-.6)*.55;
        float woods = (1.-smoothstep(17.,31.,above+(crowns-.6)*24.))*smoothstep(.27,.44,hold);
        rock *= .8+.5*crowns;
        rock = mix(rock,vec3(.026,.052,.034)*(.45+1.1*crowns+1.7*close),woods*.94);
        float heath = (1.-smoothstep(30.,52.,above))*smoothstep(.5,.76,slope)*(1.-woods);
        rock = mix(rock,mix(vec3(.077,.088,.042),vec3(.15,.072,.03),cover.y)*(1.+close),heath*.8);
        float line = mix(66.,2.,cover.z);
        float snowfall = smoothstep(line-9.,line+13.,high)*smoothstep(.43,.6,slope);
        diffuseColor.rgb = mix(rock,vec3(.74,.79,.86)*(1.+.25*close),snowfall);
        rockNormal = normalize(mix(rockNormal,up,snowfall*.62));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix*vec4(rockNormal,0.)).xyz);`)
  }
  material.customProgramCacheKey = () => 'northbound-massif-' + finish
  return material
}

/** Middle, half widths and height of a mass, in the skyline's own units; a
 * `cone` stands alone, with a crater. */
export type Mass = readonly [x: number, z: number, wide: number, deep: number, peak: number, cone?: true]
const fjordMasses: readonly Mass[] = [
  [-95, -156, 102, 76, 34],
  [115, -179, 108, 85, 45],
  [-214, -284, 212, 170, 108],
  [217, -313, 195, 215, 122],
  [-94, -482, 220, 175, 168],
  [62, -561, 248, 180, 115],
  [295, -616, 290, 235, 224],
  [-400, 45, 195, 312, 142],
  [390, 3, 202, 267, 160],
  [-82, 388, 345, 205, 127],
  [262, 402, 233, 181, 152],
]

/** A mountain that was built up from its own middle, layer on layer. */
export function coneHeight(x: number, z: number, peak: number, seed: number) {
  const r = Math.hypot(x, z) * (1 + 0.07 * n(x * 2.3 + seed, z * 2.3)), a = Math.atan2(z, x)
  const flank = (1 / (1 + (r / 0.3) ** 1.7) - 0.114) * 1.13
  // Gullies run straight down, deepest half way.
  const cut = Math.abs(n(a * 4.1 + seed, r * 1.3)) + 0.5 * Math.abs(n(a * 9.7, r * 2 + seed))
  const crater = 0.07 * (1 - smooth((r - 0.035) / 0.05))
  return peak * (flank * (1 - 0.3 * cut * smooth(r / 0.16) * smooth((0.9 - r) / 0.5)) - crater) - 3
}

export function mountains(masses = fjordMasses) {
  const root = new T.Group()
  // The far shore of the fjord, in its own group: see followSkyline.
  const opposite = new T.Group()
  opposite.name = 'skyline:opposite'
  const rock = massif('full'), light = massif('light'), mirrored = massif('plain')
  const rng = random(712)
  const grove = random(864)
  const pines = skylineTrees()
  pines.count = 0
  const pine = new T.Object3D()
  for (const [cx, cz, rx, rz, peak, cone] of masses) {
    const seed = rng() * 110
    const steps = peak > 75 ? 80 : 64
    const geo = new T.PlaneGeometry(2, 2, steps, steps)
    const p = geo.attributes.position!
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = -p.getY(i)
      p.setXYZ(i, cx + u * rx, (cone ? coneHeight : mountainHeight)(u, v, peak, seed), cz + v * rz)
    }
    geo.computeVertexNormals()
    const normal = geo.attributes.normal!,
      colors = []
    const tint = new T.Color(),
      pale = new T.Color(0x77726c),
      dark = new T.Color(0x4b4a4d)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i)
      const strata = n(x * 0.041 + z * 0.023, y * 0.43 + n(x * 0.113, z * 0.112))
      tint.copy(dark).lerp(pale, 0.5 + 0.9 * strata)
      colors.push(...tint.toArray())
    }
    if (peak < 50) {
      for (let j = 0; j < p.count; j++) {
        const y = p.getY(j),
          x = p.getX(j),
          z = p.getZ(j)
        if (
          y < 0.6 ||
          y > 30 ||
          normal.getY(j) < 0.74 ||
          grove() < 0.22 ||
          pines.count >= pines.instanceMatrix.count
        )
          continue
        const size = 2.4 + grove() * 4
        pine.position.set(x, y - 1, z)
        pine.rotation.y = x*31+z
        pine.scale.set(size * 0.23, size, size * 0.23)
        pine.updateMatrix()
        pines.setColorAt(
          pines.count,
          new T.Color(0x2e4a38).multiplyScalar(0.72 + grove() * 0.6),
        )
        pines.setMatrixAt(pines.count++, pine.matrix)
      }
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const across = cz < 0
    const hill = new T.Mesh(geo, rock)
    // Last but for the sky, so that nothing hidden behind the woods is shaded.
    hill.renderOrder = 3
    hill.layers.set(1)
    hill.userData.finish = () => { hill.material = detail.value < 0.5 ? light : rock }
    // The reflection shows every fourth vertex of the same slopes.
    const plain = new T.BufferGeometry(), index: number[] = [], row = steps + 1
    for (const [name, attribute] of Object.entries(geo.attributes)) plain.setAttribute(name, attribute)
    for (let j = 0; j < steps; j += 4)
      for (let i = 0; i < steps; i += 4) {
        const a = j * row + i, b = a + 4 * row
        index.push(a, b, a + 4, b, b + 4, a + 4)
      }
    plain.setIndex(index)
    const image = new T.Mesh(plain, mirrored)
    image.renderOrder = 3
    image.onBeforeRender = (_renderer, _scene, camera) => plain.setDrawRange(0, camera.layers.isEnabled(1) ? 0 : Infinity)
    ;(across ? opposite : root).add(hill, image)
  }
  opposite.add(pines)
  root.add(opposite)
  return root
}

/** How high woods and heath climb on a skyline that stands still. */
export function skylineWoods(backdrop: T.Object3D, above: number) {
  inland.value = above
  backdrop.traverse((part) => part.userData.finish?.())
}

/** Keeps the skyline around the traveller, except that the fjord's far shore
 *  stays behind the fjord: walking inland, it falls back into the haze. */
export function followSkyline(backdrop: T.Object3D, at: { x: number; y?: number; z: number }) {
  inland.value = (0.9 * Math.max(0, (at.y ?? 0) - 6)) / backdrop.scale.y
  backdrop.position.set(at.x, 0, at.z)
  backdrop.traverse((part) => part.userData.finish?.())
  const opposite = backdrop.getObjectByName('skyline:opposite')!
  opposite.position.z = -Math.max(0, at.z) / backdrop.scale.z
}
