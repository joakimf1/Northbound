// The ice in the bight (seafaring/ice.ts): a plate cut along the same edge the
// traveller and the boats meet, with fractures and bubbles down in the clear
// ice, snow combed into drifts, broken slabs along the beach and loose floes
// off the edge. Spruce tops mark how far it bears; Ottar's sledge and chisel
// stand by the way out. Built the first time there is ice to see.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chisel } from '../character/field-props.ts'
import { iceEdge, iceBounds, iceInside, iceOn, iceTop, thinRim, type Ice } from '../seafaring/ice.ts'
import { hole, type Hole } from '../seafaring/ice-fishing.ts'
import { iceSledge } from './ice-sledge.ts'
import { canopy, shoots } from './boughs.ts'
import { crafted } from './craft.ts'
import { random } from './cove.ts'
import { day } from './daylight.ts'
import { stone } from './fjord-forms.ts'
import { iceMap, iceTile } from './ice-map.ts'
import { regionHeight } from './region.ts'
import { sledge } from './ice-places.ts'

/** How ragged a cut hole is at an angle round it. */
const ragged = (a: number, seed: number) => 1 + 0.11 * Math.sin(3 * a + seed) + 0.07 * Math.sin(7 * a - 2 * seed) + 0.035 * Math.sin(13 * a + seed)

type Corner = { x: number; z: number; f: number; bed: number }
/** The snow on the ice goes on up the beach to this height. */
const drape = 0.62
/** The plate, its edge along `iceInside` = 0, and the lip down to the water. */
function plate() {
  const step = 0.32, { west, east, north, south } = iceBounds
  const across = Math.ceil((east - west) / step), along = Math.ceil((south - north) / step)
  const corners: Corner[] = []
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const x = west + i * step, z = north + j * step
      corners.push({ x, z, f: iceInside(x, z), bed: regionHeight(x, z) })
    }
  const position: number[] = [], normal: number[] = [], inside: number[] = [], bed: number[] = []
  // Past the beach the same snow goes on over the stones until it meets what lies on land.
  const put = (c: Corner, y = Math.max(iceTop, c.bed + 0.03), n: readonly number[] = [0, 1, 0]) => {
    position.push(c.x, y, c.z)
    normal.push(...n)
    inside.push(Math.max(0, c.f))
    bed.push(c.bed)
  }
  const cut = (a: Corner, b: Corner): Corner => {
    const t = a.f / (a.f - b.f)
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, f: 0, bed: a.bed + (b.bed - a.bed) * t }
  }
  const lip = (a: Corner, b: Corner) => {
    if (Math.max(a.bed, b.bed) > -0.02) return
    // Going round with the ice on the left, outward is to the right.
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = [-(b.z - a.z) / l, 0.25, (b.x - a.x) / l] as const
    const rows = [iceTop, iceTop - 0.03, -0.16]
    for (let k = 0; k < 2; k++) {
      put(a, rows[k], n), put(b, rows[k], n), put(b, rows[k + 1], n)
      put(a, rows[k], n), put(b, rows[k + 1], n), put(a, rows[k + 1], n)
    }
  }
  const triangle = (all: readonly [Corner, Corner, Corner]) => {
    if (all.every((c) => c.bed > drape)) return
    const kept: Corner[] = [], edge: Corner[] = []
    all.forEach((a, i) => {
      const b = all[(i + 1) % 3]!
      if (a.f > 0) kept.push(a)
      if (a.f > 0 !== b.f > 0) {
        const c = cut(a, b)
        kept.push(c)
        edge.push(c)
      }
    })
    for (let i = 2; i < kept.length; i++) put(kept[0]!), put(kept[i - 1]!), put(kept[i]!)
    if (edge.length === 2) {
      const out = all.find((c) => c.f <= 0)!
      const [a, b] = edge as [Corner, Corner]
      const right = -(b.z - a.z) * (out.x - a.x) + (b.x - a.x) * (out.z - a.z) > 0
      if (right) lip(a, b)
      else lip(b, a)
    }
  }
  const row = across + 1
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const a = corners[j * row + i]!, b = corners[j * row + i + 1]!, c = corners[(j + 1) * row + i]!, d = corners[(j + 1) * row + i + 1]!
      if (Math.max(a.f, b.f, c.f, d.f) <= 0) continue
      triangle([a, c, b])
      triangle([b, c, d])
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('inside', new T.Float32BufferAttribute(inside, 1))
  g.setAttribute('bed', new T.Float32BufferAttribute(bed, 1))
  return g
}

/** A broken piece: `radius` across, with worn corners and a rough edge. */
function floe(seed: number, radius: number, thick: number) {
  const rng = random(seed), count = 5 + Math.floor(rng() * 3)
  const corners = Array.from({ length: count }, (_, i) => {
    const a = ((i + 0.55 * (rng() - 0.5)) / count) * Math.PI * 2
    return { x: Math.cos(a), z: Math.sin(a), reach: 0.72 + 0.3 * rng() }
  })
  const sides = 40
  /** Distance to the edge at an angle: straight sides that round off where they meet. */
  const reach = (a: number) => {
    const x = Math.cos(a), z = Math.sin(a)
    let sum = 0
    for (const c of corners) sum += Math.max(0, (x * c.x + z * c.z) / c.reach) ** 14
    return radius * Math.min(1.35, sum ** (-1 / 14)) * (1 + 0.02 * Math.sin(9 * a + seed) + 0.014 * Math.sin(17 * a - seed))
  }
  const profile = [[0, 0.5], [0.55, 0.5], [0.93, 0.49], [0.99, 0.36], [1, 0.05], [0.985, -0.32], [0.9, -0.5], [0, -0.5]] as const
  const position: number[] = [], index: number[] = []
  profile.forEach(([r, y], k) => {
    for (let i = 0; i <= sides; i++) {
      const a = ((i % sides) / sides) * Math.PI * 2, d = reach(a) * r
      const rough = k > 2 && k < 6 ? 0.05 * radius * Math.sin(a * 23 + k * 2 + seed) * Math.sin(a * 5 + k) * 0.4 : 0
      position.push(Math.cos(a) * (d + rough), y * thick + 0.012 * Math.sin(3 * a + seed) * r * (k < 3 ? 1 : 0), Math.sin(a) * (d + rough))
      if (k && i < sides) {
        const p = (k - 1) * (sides + 1) + i, q = p + sides + 1
        index.push(p, p + 1, q, p + 1, q + 1, q)
      }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const flat = g.toNonIndexed(), n = flat.attributes.position!.count
  flat.setAttribute('inside', new T.Float32BufferAttribute(new Float32Array(n).fill(3), 1))
  flat.setAttribute('bed', new T.Float32BufferAttribute(new Float32Array(n).fill(-3), 1))
  return flat
}

/** Slabs the tide has pushed up where the ice meets the beach. */
function slabs() {
  const rng = random(911), parts: T.BufferGeometry[] = [], turn = new T.Matrix4(), at = new T.Vector3()
  for (let x = 11.6; x < 22; x += 0.42 + 0.75 * rng()) {
    let z = 1.4
    while (z > -16 && regionHeight(x, z) > iceTop) z -= 0.12
    if (iceInside(x, z) < 1) continue
    const radius = 0.16 + 0.3 * rng() ** 1.7, thick = 0.055 + 0.045 * rng(), lean = 0.12 + 0.5 * rng()
    turn.makeRotationFromEuler(new T.Euler(lean * (rng() < 0.8 ? 1 : -0.5), rng() * 6.28, lean * (rng() - 0.5), 'YXZ'))
    at.set(x + 0.3 * (rng() - 0.5), iceTop + radius * 0.3 * lean, z + 0.35 * (rng() - 0.6))
    parts.push(floe(Math.floor(rng() * 9999), radius, thick).applyMatrix4(turn.setPosition(at)))
  }
  return parts
}
/** Loose floes a little way off the edge. */
function adrift() {
  const rng = random(437), parts: T.BufferGeometry[] = []
  for (let k = 0; k < 90 && parts.length < 15; k++) {
    const x = iceBounds.west + rng() * 15, z = iceBounds.north + 1 + rng() * 15
    const f = iceInside(x, z), radius = 0.14 + 0.4 * rng() ** 2
    if (f > -radius - 0.06 || f < -radius - 0.7 || f === -1 || regionHeight(x, z) > -0.5) continue
    parts.push(floe(k * 37 + 5, radius, 0.075).rotateY(rng() * 6).translate(x, 0.018, z))
  }
  return parts
}

const heads: Record<Ice, string> = { none: '', skim: '#define SKIM\n', firm: '#define FIRM\n', breaking: '#define BREAKING\n' }
function iceMaterial(stage: Ice, holes: { value: T.Vector3[] }) {
  const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, name: 'ice:' + stage })
  material.customProgramCacheKey = () => 'ice:' + stage
  material.onBeforeCompile = (s) => {
    s.uniforms.ice = { value: iceMap() }
    s.uniforms.holes = holes
    s.uniforms.sunlight = day
    s.vertexShader = 'attribute float inside, bed;\nvarying vec3 place;\nvarying float vInside, vBed;\n' +
      s.vertexShader.replace('#include <project_vertex>', 'place=(modelMatrix*vec4(transformed,1.)).xyz;\nvInside=inside;\nvBed=bed;\n#include <project_vertex>')
    s.fragmentShader = heads[stage] + 'uniform sampler2D ice;\nuniform vec3 holes[4];\nuniform float sunlight;\nvarying vec3 place;\nvarying float vInside, vBed;\n' +
      s.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 p = place.xz/${iceTile}.;
        vec3 ray = normalize(place-cameraPosition);
        float facing = clamp((vec4(normalize(vNormal),0.)*viewMatrix).y,0.,1.), away = length(place-cameraPosition);
        float slush = 0., melt = texture2D(ice,place.xz*.37).a*.6+texture2D(ice,place.zx*.9).a*.4;
        #ifdef FIRM
          for(int i=0;i<4;i++){
            if(holes[i].z<.5) continue;
            vec2 q = place.xz-holes[i].xy;
            float d = length(q);
            if(d>.7) continue;
            float a = atan(q.y,q.x), seed = holes[i].x;
            float edge = ${hole.radius.toFixed(2)}*(1.+.11*sin(3.*a+seed)+.07*sin(7.*a-2.*seed)+.035*sin(13.*a+seed));
            if(d<edge && facing>.6) discard;
            slush = max(slush,1.-smoothstep(edge+.02,edge+.06+.36*melt,d));
          }
        #endif
        float open = 0.;
        #ifdef BREAKING
          // The plate has come apart into floes with water between them.
          vec2 u = place.xz*.62+.23*(texture2D(ice,p*.7).ra-.5), cell = floor(u);
          float first = 9., second = 9.;
          for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
            vec2 c = cell+vec2(i,j);
            vec3 h = fract(vec3(c.xyx)*vec3(.1031,.103,.0973));
            h += dot(h,h.yzx+33.33);
            float d = length(u-c-.5-.8*(fract((h.xx+h.yz)*h.zy)-.5));
            if(d<first){ second = first; first = d; } else second = min(second,d);
          }
          open = second-first;
          if(open<.07+.05*texture2D(ice,p*3.).a && facing>.6) discard;
        #endif
        vec4 top = texture2D(ice,p), wide = texture2D(ice,p.yx*.31+.21), grain = texture2D(ice,p*4.3+.13);
        // Light bends on its way in: what lies deeper slides more as one walks.
        vec2 slip = .72*ray.xz/max(.3,-ray.y)/${iceTile}.;
        float below = 1.-smoothstep(9.,26.,away);
        float cracks = max(.8*top.r,texture2D(ice,p+slip*.05).r*.9);
        cracks = max(cracks,.6*texture2D(ice,p*1.31+.4+slip*.14).r);
        float bubbles = .9*texture2D(ice,p*1.9+slip*.09).g + .55*texture2D(ice,p*3.1+.37+slip*.2).g*below;
        float shoal = smoothstep(-1.9,-.15,vBed);
        if(vBed>.2+.55*wide.b*grain.b+.12*(top.a-.5) || (vBed>-.03 && vInside<.2+.9*wide.b*grain.b)) discard;
        vec3 clear = mix(vec3(.011,.034,.040),vec3(.046,.074,.066),shoal);
        // Never quite clear: clouds of finer air in it.
        clear += vec3(.038,.060,.064)*smoothstep(.35,.85,wide.b*.6+top.a*.5);
        float thin = 1.-smoothstep(.15,${(thinRim + 0.25).toFixed(2)},vInside);
        clear = mix(clear,vec3(.020,.038,.042)+.03*top.a,.6*thin);
        clear += vec3(.25,.35,.38)*cracks*(.62-.3*thin) + vec3(.24,.31,.32)*bubbles*(.6-.4*thin);
        float lay = .7*smoothstep(-.12,.1,vBed)+.62*top.b+.58*wide.b+.30*shoal-.60*(1.-smoothstep(.35,2.3,vInside+.7*(grain.a-.5)))+.07*(grain.a-.5);
        lay -= .45*slush;
        #ifdef SKIM
          // New ice: needles have shot across still water, nothing more.
          vec2 lean = vec2(p.x*.83-p.y*.56,p.x*.56+p.y*.83);
          float feather = smoothstep(.16,.9,texture2D(ice,lean*vec2(1.9,1.5)).r*wide.b+.5*texture2D(ice,p.yx*2.7+.3).r*(1.-wide.b));
          clear = vec3(.012,.034,.041)+vec3(.040,.054,.057)*smoothstep(.3,.8,wide.b*.6+top.a*.4)+vec3(.055,.072,.076)*feather;
          if(vBed>-.03+.05*top.a) discard;
          float snow = 0., crust = .12*feather;
        #else
          float snow = smoothstep(.60,.70,lay)*smoothstep(.35,.7,facing), crust = smoothstep(.42,.62,lay)*(1.-snow);
        #endif
        #ifdef BREAKING
          snow *= .45;
          clear = mix(clear,vec3(.17,.215,.225)*(.7+.6*top.a),.62);
          crust = max(crust,.7*(1.-smoothstep(.1,.22,open)));
        #endif
        // The lip is crusted white by the spray that froze on it.
        float lip = 1.-smoothstep(.02,.20+.22*grain.a,vInside);
        vec3 rime = vec3(.50,.58,.62)*(.66+.6*grain.a);
        vec3 side = mix(vec3(.15,.26,.29),vec3(.42,.53,.56),.35*top.a+.4*grain.a);
        vec3 look = mix(clear,rime,clamp(.42*crust*(.5+grain.a)+.55*lip,0.,.9));
        look = mix(look,vec3(.23,.29,.31)*(.7+.7*grain.a),.85*slush);
        look = mix(look,side,1.-smoothstep(.35,.8,facing));
        // Ripples across the drifts; the lee sides lie in blue shade.
        vec2 e = vec2(.022,0.);
        vec2 slope = vec2(texture2D(ice,p+e.xy).b-top.b,texture2D(ice,p+e.yx).b-top.b);
        vec3 powder = vec3(.75,.82,.88)*(.82+.16*grain.a+.10*top.a)*(1.+1.1*clamp(slope.x+.7*slope.y,-.22,.16));
        look = mix(look,powder,snow);
        diffuseColor.rgb = look;
        roughnessFactor = mix(.13+.10*grain.a+.38*crust+.3*lip+.12*slush,.93,snow);
        float glaze = (1.-snow)*(1.-.62*crust)*(1.-.7*lip)*smoothstep(.4,.8,facing);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal-(viewMatrix*vec4(vec3(slope.x,0.,slope.y)*(2.1*snow+.25*glaze),0.)).xyz);`)
        .replace('#include <opaque_fragment>', `
        #ifdef USE_FOG
          vec3 up = normalize((vec4(normal,0.)*viewMatrix).xyz), back = reflect(ray,up);
          float mirror = .025+.975*pow(1.-max(dot(-ray,up),0.),5.);
          // Low rays meet the far shore and the hills, not the sky.
          vec3 sky = airTint(vec3(back.x,abs(back.y),back.z))*mix(.55,.92,smoothstep(.03,.30,back.y));
          outgoingLight = mix(outgoingLight,sky,glaze*mirror*.82);
        #endif
        #include <opaque_fragment>`)
  }
  return material
}

/** The walls of a cut hole and the chips thrown up round it. */
function cutHole(h: Hole, wall: T.Material, chips: T.Material) {
  const group = new T.Group(), sides = 56, rows = [iceTop + 0.004, iceTop - 0.02, iceTop - 0.055, -0.12]
  const position: number[] = [], index: number[] = [], color: number[] = []
  rows.forEach((y, k) => {
    for (let i = 0; i <= sides; i++) {
      const a = ((i % sides) / sides) * Math.PI * 2
      // Each stroke of the chisel left a facet.
      const facet = 0.006 * Math.abs(Math.sin(a * 11 + k * 1.3 + h.x)) + 0.004 * Math.sin(a * 29 + k * 2.4)
      const r = hole.radius * ragged(a, h.x) + (k ? facet : 0.004) - 0.012 * k
      position.push(h.x + Math.cos(a) * r, y, h.z + Math.sin(a) * r)
      const light = [1, 0.72, 0.42, 0.13][k]! * (0.86 + 0.14 * Math.sin(a * 17 + h.z * 3))
      color.push(0.52 * light, 0.68 * light, 0.73 * light)
      if (k && i < sides) {
        const p = (k - 1) * (sides + 1) + i, q = p + sides + 1
        index.push(p, q, p + 1, p + 1, q, q + 1)
      }
    }
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  group.add(new T.Mesh(g, wall))
  const rng = random(Math.round(Math.abs(h.x * 971 + h.z * 389)) + 3), count = 85
  const heap = new T.InstancedMesh(chipShape(), chips, count), m = new T.Matrix4(), q = new T.Quaternion(), tint = new T.Color()
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, out = rng() ** 1.8, d = hole.radius * ragged(a, h.x) + 0.035 + 0.3 * out
    const size = (0.007 + 0.03 * rng() ** 2.2) * (1 - 0.45 * out)
    q.setFromEuler(new T.Euler(rng() * 6, rng() * 6, rng() * 6))
    heap.setMatrixAt(i, m.compose(new T.Vector3(h.x + Math.cos(a) * d, iceTop + size * 0.42, h.z + Math.sin(a) * d), q, new T.Vector3(size * (0.8 + rng()), size * (0.45 + 0.4 * rng()), size)))
    heap.setColorAt(i, tint.setRGB(0.44, 0.55, 0.60).lerp(new T.Color(0.78, 0.86, 0.9), rng()))
  }
  group.add(heap)
  for (const mesh of group.children as T.Mesh[]) {
    mesh.receiveShadow = true
    mesh.layers.set(1)
  }
  return group
}
let chip: T.BufferGeometry | undefined
const chipShape = () => (chip ??= stone(5, 2))

/** Where the spruce tops stand, just inside where the ice stops bearing. */
export function markers() {
  const out: { x: number; z: number }[] = []
  let due = 1.2
  for (let i = 1; i < iceEdge.length; i++) {
    const [ax, az] = iceEdge[i - 1]!, [bx, bz] = iceEdge[i]!, long = Math.hypot(bx - ax, bz - az)
    for (; due < long; due += 2.5) {
      const t = due / long
      let x = ax + (bx - ax) * t, z = az + (bz - az) * t
      for (let k = 0; k < 40 && iceInside(x, z) < thinRim + 0.1; k++) {
        x -= ((bz - az) / long) * 0.1
        z += ((bx - ax) / long) * 0.1
      }
      if (iceInside(x, z) >= thinRim + 0.1 && regionHeight(x, z) < -0.35) out.push({ x, z })
    }
    due -= long
  }
  return out
}
function twigs() {
  const leaves = new T.MeshLambertMaterial({ map: shoots(), vertexColors: true, side: T.DoubleSide, alphaTest: 0.34 })
  leaves.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;')
      // Hoarfrost on the tips.
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb*.55,vec3(.72,.79,.84),.62*smoothstep(.22,.62,diffuseColor.g));')
  }
  const at = markers(), rng = random(61), m = new T.Matrix4(), q = new T.Quaternion()
  const crown = new T.InstancedMesh(canopy(6, 4, 3), leaves, at.length)
  const stem = new T.InstancedMesh(new T.CylinderGeometry(0.004, 0.012, 1, 12, 4).translate(0, 0.5, 0), new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 }), at.length)
  at.forEach(({ x, z }, i) => {
    const tall = 0.95 + 0.35 * rng()
    q.setFromEuler(new T.Euler(0.3 * (rng() - 0.5), rng() * 6.28, 0.3 * (rng() - 0.5)))
    m.compose(new T.Vector3(x, iceTop - 0.06, z), q, new T.Vector3(tall * (0.8 + 0.3 * rng()), tall, tall * (0.8 + 0.3 * rng())))
    crown.setMatrixAt(i, m)
    stem.setMatrixAt(i, m.compose(new T.Vector3(x, iceTop - 0.06, z), q, new T.Vector3(1, tall * 0.97, 1)))
  })
  for (const mesh of [crown, stem]) mesh.castShadow = true
  return [crown, stem]
}

export function iceView(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'winter-ice'
  group.visible = false
  scene.add(group)
  const holes = { value: Array.from({ length: hole.most }, () => new T.Vector3()) }
  let body: T.Mesh | undefined
  let camp: T.Group | undefined
  let tool: T.Group | undefined
  let stage: Ice = 'none'
  let shown = ''
  const looks = new Map<Ice, T.Material>()
  const wall = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, side: T.DoubleSide })
  const chips = new T.MeshStandardMaterial({ roughness: 0.3 })
  const cuts = new T.Group()
  group.add(cuts)
  function build() {
    const parts = [plate(), ...slabs(), ...adrift()]
    body = new T.Mesh(mergeGeometries(parts)!)
    parts.forEach((g) => g.dispose())
    body.receiveShadow = true
    group.add(body)
    camp = new T.Group()
    const frame = new T.Matrix4().makeRotationY(sledge.yaw).setPosition(sledge.x, iceTop, sledge.z)
    camp.add(...twigs(), crafted(88, iceSledge, { name: 'ice:sledge', frame, reach: 18 }))
    // The chisel stands by the sledge, its edge in the ice.
    tool = new T.Group()
    chisel(tool)
    tool.position.set(sledge.x + 0.75, iceTop - 0.08, sledge.z + 0.35)
    tool.rotation.set(0.09, 0.4, -0.07)
    camp.add(tool)
    group.add(camp)
    group.traverse((node) => node.layers.set(1))
  }
  return {
    group,
    /** `cutting`: the traveller has the chisel. */
    update(seconds: number, at: { x: number; z: number }, open: readonly Hole[], cutting: boolean, shownNow: boolean) {
      const now = iceOn(seconds)
      group.visible = shownNow && now !== 'none' && Math.hypot(at.x - 15, at.z + 7) < 190
      if (!group.visible) return
      if (!body) build()
      if (now !== stage) {
        stage = now
        if (!looks.has(now)) looks.set(now, iceMaterial(now, holes))
        body!.material = looks.get(now)!
      }
      camp!.visible = now === 'firm'
      tool!.visible = !cutting
      const key = open.map((h) => h.x + ',' + h.z).join(' ')
      if (key === shown) return
      shown = key
      for (const old of [...cuts.children]) {
        cuts.remove(old)
        old.traverse((node) => {
          if (node instanceof T.InstancedMesh) node.dispose()
          else if (node instanceof T.Mesh) node.geometry.dispose()
        })
      }
      holes.value.forEach((v, i) => {
        const h = open[i]
        v.set(h?.x ?? 0, h?.z ?? 0, h ? 1 : 0)
        if (h) cuts.add(cutHole(h, wall, chips))
      })
    },
  }
}
