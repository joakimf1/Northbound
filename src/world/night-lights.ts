// Ravnhavn after dark: the hearth's glow in the windows and under the doors
// of the houses people live in (until they go to bed, and again before
// dawn), warm pools of light on the ground in front, and torches either side
// of the longhouse doors. Everything that glows is one additive mesh (one
// draw, main view only); no extra lights, so the cost stays flat.
import * as T from 'three'
import { dwellings } from './ravnhavn-layout.ts'
import { hall, hallDoors } from './hall-layout.ts'
import { bedtime, residents } from './roster.ts'
import type { Land } from './cove.ts'

/** Slot of the torches in the levels uniform; houses use 0…5. */
const torchSlot = 7

/** The hours a house's fire shows: from dusk until the last goes to bed, and before dawn. */
export function houseHours(house: string) {
  const living = residents.filter((r) => r.home === house)
  if (!living.length) return undefined
  return {
    bed: Math.max(...living.map((r) => bedtime(r.id).from)) + 0.35,
    wake: Math.min(...living.map((r) => bedtime(r.id).to)) - 0.3,
  }
}

const smooth = (a: number, b: number, x: number) => T.MathUtils.smoothstep(x, a, b)

/** 0–1: how brightly a house's fire shows through its windows at `hour`. */
export function hearthLevel(hours: { bed: number; wake: number }, hour: number) {
  // Lit through the evening until bed (bedtimes fall before midnight)…
  const evening = hour >= 12 ? smooth(15, 16, hour) * (1 - smooth(hours.bed, hours.bed + 0.35, hour)) : 0
  // …rekindled before dawn and kept until well into the morning…
  const morning = hour < 12 ? smooth(hours.wake, hours.wake + 0.25, hour) * (1 - smooth(9, 10, hour)) : 0
  // …and embers between.
  return Math.max(evening, morning, 0.06)
}

interface Quad {
  /** Four world corners (flat), or one centre (billboard). */
  points: T.Vector3[]
  kind: 0 | 1 | 2 | 3 | 4
  slot: number
  size?: [number, number]
  /** Brightness multiplier. */
  gain: number
}

const vertexShader = `
attribute vec2 corner;
attribute vec2 size;
attribute vec3 info; // kind, slot, gain
uniform float levels[8], time;
varying vec2 q;
varying float kind;
varying float level;
varying float seed;
void main() {
  kind = info.x;
  level = levels[int(info.y)] * info.z;
  seed = info.y * 3.7 + position.x * 1.3 + position.z * 0.7;
  q = corner;
  vec4 world = modelMatrix * vec4(position, 1.);
  vec4 view = viewMatrix * world;
  if (kind > 3.5) {
    float age = fract(time*(.48+.19*sin(seed*74.))+seed*13.);
    float swirl = seed*41.+age*6.;
    view.xyz += mat3(viewMatrix)*vec3(age*(.32+.29*sin(swirl)),
      age*(1.82-.53*age), age*.24*cos(swirl));
    view.xy += corner * size * (1.-.48*age);
    level *= smoothstep(0.,.1,age)*(1.-smoothstep(.36,1.,age));
  } else if (kind > .5 && kind < 2.5) {
    // Billboards: grow from the centre in view space.
    view.xy += corner * size * .5;
  }
  gl_Position = projectionMatrix * view;
}`

const fragmentShader = `
uniform float time;
varying vec2 q;
varying float kind;
varying float level;
varying float seed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  float flicker = .86 + .09 * sin(time * 7.3 + seed) + .05 * sin(time * 13.1 + seed * 2.);
  vec3 warm = vec3(1., .55, .2);
  vec3 c;
  if (kind < .5) {
    // A pane lit from inside: brighter low down (the hearth), soft edges.
    float edge = smoothstep(1., .82, abs(q.x)) * smoothstep(1., .8, abs(q.y));
    c = mix(warm, vec3(1., .78, .45), .5 - .5 * q.y) * edge * (1.1 - .35 * q.y) * 1.25;
  } else if (kind < 1.5) {
    // Halo round a window or a flame.
    float d = length(q);
    c = warm * pow(max(0., 1. - d), 2.2) * .55;
  } else if (kind < 2.5) {
    // A torch flame: a flickering tongue, white-hot at the root.
    vec2 p = q * vec2(1., .5) + vec2(0., .5);
    float n = noise(vec2(q.x * 3. + seed, q.y * 2.5 - time * 3.2)) + .5 * noise(vec2(q.x * 7., q.y * 6. - time * 6.));
    float w = (1. - p.y) * .55 * (.75 + .5 * n);
    float lean = p.y*p.y*(.24*sin(seed*2.+time*4.)+.53*(n-.52));
    float body = (1.-smoothstep(.35*w,w+.001,abs(q.x-lean))) *
      (1.-smoothstep(.5+.24*n,1.,p.y))*smoothstep(-.02,.12,p.y);
    c = mix(vec3(1., .32, .06), vec3(1., .9, .6), (1.-smoothstep(.1, .7, p.y))) * body * 2.2;
    flicker = 1.;
  } else if (kind > 3.5) {
    c = vec3(1.,.38,.058) * (1.-smoothstep(.12,1.,length(q))) * 1.8;
  } else {
    // Light thrown on the ground or a wall: a soft pool.
    float d = length(q);
    c = warm * pow(max(0., 1. - d), 1.7) * .42;
  }
  gl_FragColor = vec4(c * level * flicker, 1.);
}`

export function nightLights(land: Land, time: T.IUniform<number>) {
  const quads: Quad[] = []
  const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
  /** A pane facing -z (the front of a house) centred at (x, y, z). */
  const pane = (x: number, y: number, z: number, w: number, h: number, slot: number, gain = 1) =>
    quads.push({
      points: [v(x - w / 2, y - h / 2, z), v(x + w / 2, y - h / 2, z), v(x + w / 2, y + h / 2, z), v(x - w / 2, y + h / 2, z)],
      kind: 0,
      slot,
      gain,
    })
  const billboard = (kind: 1 | 2, x: number, y: number, z: number, w: number, h: number, slot: number, gain = 1) =>
    quads.push({ points: [v(x, y, z)], kind, slot, size: [w, h], gain })
  /** A pool of light on the ground, conforming to it (n × n cells). */
  const pool = (x: number, z: number, w: number, d: number, slot: number, gain: number) => {
    const n = 4
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x0 = x - w / 2 + (w * i) / n,
          x1 = x0 + w / n,
          z0 = z - d / 2 + (d * j) / n,
          z1 = z0 + d / n
        const at = (px: number, pz: number) => v(px, land.height(px, pz) + 0.04, pz)
        quads.push({
          points: [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)],
          kind: 3,
          slot,
          gain,
          size: [w, d],
        })
        // The corners' place in the whole pool, for the falloff.
        ;(quads.at(-1) as Quad & { pool: number[] }).pool = [
          ((x0 - x) / w) * 2, ((z0 - z) / d) * 2,
          ((x1 - x) / w) * 2, ((z1 - z) / d) * 2,
        ]
      }
  }

  const lit: { slot: number; hours: { bed: number; wake: number } }[] = []
  dwellings.forEach((house, slot) => {
    const hours = houseHours(house.id)
    if (!hours) return
    lit.push({ slot, hours })
    const { x, z, w, d } = house
    const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => land.height(x + (i * w) / 2, z + (j * d) / 2)))
    const floor = Math.max(...corners) + 0.06
    const front = z - d / 2
    // Light under and round the door (settlement.ts: 0.88 m wide).
    pane(x, floor + 0.03, front - 0.145, 0.8, 0.05, slot, 1.4)
    pane(x, floor + 1.77, front - 0.145, 0.78, 0.025, slot, 0.8)
    pool(x, front - 1.1, 2.4, 2, slot, 0.75)
    if (w > 3.5)
      for (const side of [-1, 1]) {
        const wx = x + side * (w / 2) * 0.63
        pane(wx, floor + 1.34, front - 0.145, 0.34, 0.34, slot)
        billboard(1, wx, floor + 1.34, front - 0.3, 1.3, 1.3, slot, 0.8)
        pool(wx, front - 1.25, 1.8, 1.9, slot, 1)
      }
  })

  // Torches flanking the longhouse's doors, on the outside of the walls.
  const torches: { x: number; y: number; z: number; out: T.Vector3 }[] = []
  const wd = hallDoors.west,
    sd = hallDoors.south
  const mount = hall.floor + 1.95
  for (const s of [-1, 1]) {
    torches.push({ x: wd.x - 0.3, y: mount, z: wd.z + s * (wd.width / 2 + 0.45), out: v(-1, 0, 0) })
    torches.push({ x: sd.x + s * (sd.width / 2 + 0.45), y: mount, z: sd.z - 0.3, out: v(0, 0, -1) })
  }
  for (const t of torches) {
    billboard(2, t.x + t.out.x * 0.08, t.y + 0.3, t.z + t.out.z * 0.08, 0.24, 0.5, torchSlot)
    billboard(1, t.x + t.out.x * 0.1, t.y + 0.3, t.z + t.out.z * 0.1, 2.2, 2.2, torchSlot, 0.9)
    pool(t.x + t.out.x * 1.2, t.z + t.out.z * 1.2, 3.6, 3.6, torchSlot, 0.9)
    // A warm patch on the wall behind.
    const along = t.out.x !== 0 ? v(0, 0, 1) : v(1, 0, 0)
    const c = v(t.x - t.out.x * 0.17, t.y + 0.2, t.z - t.out.z * 0.17)
    const corner = (a: number, b: number) => c.clone().addScaledVector(along, a * 1.5).add(v(0, b * 1.3, 0))
    quads.push({
      points: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
      kind: 3,
      slot: torchSlot,
      gain: 0.8,
      size: [3, 2.6],
    })
  }

  const { glow, levels } = lightBatch(quads, time)
  glow.name = 'ravnhavn:night-lights'

  // The torches themselves: a pole in an iron bracket.
  const iron = new T.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.6, metalness: 0.5 })
  const wood = new T.MeshStandardMaterial({ color: 0x4a3322, roughness: 0.9 })
  const hardware = new T.Group()
  for (const t of torches) {
    const tilt = new T.Group()
    tilt.position.set(t.x, t.y, t.z)
    // Leaning out from the wall.
    tilt.rotation.set(t.out.z * -0.35, 0, t.out.x * 0.35)
    const pole = new T.Mesh(new T.CylinderGeometry(0.032, 0.026, 0.6, 7), wood)
    pole.position.y = -0.05
    const cup = new T.Mesh(new T.CylinderGeometry(0.07, 0.045, 0.13, 8, 1, true), iron)
    cup.position.y = 0.24
    tilt.add(pole, cup)
    const bracket = new T.Mesh(new T.BoxGeometry(0.05, 0.05, 0.22), iron)
    bracket.position.set(t.x - t.out.x * 0.1, t.y - 0.08, t.z - t.out.z * 0.1)
    if (t.out.x !== 0) bracket.rotation.y = Math.PI / 2
    hardware.add(tilt, bracket)
  }
  hardware.traverse((o) => o.layers.set(1))

  const root = new T.Group()
  root.add(glow, hardware)
  return {
    root,
    /** `lamps`: 0 by day … 1 at night (daylight.ts). */
    update(hour: number, lamps: number) {
      const dark = T.MathUtils.clamp(lamps * 1.4, 0, 1)
      for (const { slot, hours } of lit) levels.value[slot] = dark * hearthLevel(hours, hour)
      levels.value[torchSlot] = dark
      glow.visible = dark > 0.01
    },
  }
}

function lightBatch(quads: Quad[], time: T.IUniform<number>) {
  // One mesh of quads.
  const position: number[] = [],
    corner: number[] = [],
    size: number[] = [],
    info: number[] = [],
    index: number[] = []
  const unit = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  for (const quad of quads) {
    const base = position.length / 3
    const sub = (quad as Quad & { pool?: number[] }).pool
    for (let k = 0; k < 4; k++) {
      const p = quad.points[quad.points.length === 1 ? 0 : k]!
      position.push(p.x, p.y, p.z)
      const [cx, cy]: readonly number[] = sub
        ? [k === 0 || k === 3 ? sub[0]! : sub[2]!, k < 2 ? sub[1]! : sub[3]!]
        : unit[k]!
      corner.push(cx!, cy!)
      size.push(...(quad.size ?? [1, 1]))
      info.push(quad.kind, quad.slot, quad.gain)
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('corner', new T.Float32BufferAttribute(corner, 2))
  geometry.setAttribute('size', new T.Float32BufferAttribute(size, 2))
  geometry.setAttribute('info', new T.Float32BufferAttribute(info, 3))
  geometry.setIndex(index)
  geometry.computeBoundingSphere()
  const levels = { value: new Array(8).fill(0) as number[] }
  const material = new T.ShaderMaterial({
    uniforms: { levels, time },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const glow = new T.Mesh(geometry, material)
  glow.frustumCulled = false
  glow.layers.set(1)
  glow.renderOrder = 2

  return { glow, levels }
}

// Reuse the torch shader for the open hearths. A batch shares one clock and
// one draw call regardless of how many tongues of fire are burning.
export function openFires(centres: T.Vector3[], time: T.IUniform<number>) {
  const quads: Quad[] = []
  for (const centre of centres) {
    quads.push({ points: [centre], kind: 1, gain: .65, slot: 0, size: [1.65, 1.25] })
    for (let i=0; i<13; i++) {
      const offset = new T.Vector3(.18*Math.sin(i*2.4),.08,.12*Math.cos(i*2.4))
      quads.push({points:[centre.clone().add(offset)],kind:4,slot:0,gain:.94,size:[.014,.029]})
    }
    for (let j = -3; j <= 3; j++) {
      const phase = j * 3.67 + centre.x
      const height = .67 - .075 * Math.abs(j) + .16 * Math.sin(phase)
      const offset = new T.Vector3(j * .084, height / 2 - .23, .066 * Math.sin(j))
      const width = .58 + .17 * Math.cos(phase)
      quads.push({ points: [centre.clone().add(offset)], kind: 2, gain: .48, slot: 0, size: [width, height] })
    }
  }
  const { glow, levels } = lightBatch(quads, time)
  levels.value[0] = 1
  glow.name = 'hrafnfjord:hearths'
  return glow
}

/** The small flame of an oil lamp, with its root at `at`. */
export function lampLight(at: T.Vector3, time: T.IUniform<number>) {
  const centre = at.clone().add(new T.Vector3(0, 0.055, 0))
  const { glow, levels } = lightBatch([
    { points: [centre], kind: 1, gain: 0.4, slot: 0, size: [0.55, 0.55] },
    { points: [centre], kind: 2, gain: 0.9, slot: 0, size: [0.075, 0.13] },
  ], time)
  levels.value[0] = 1
  glow.geometry.boundingSphere!.radius = 0.4
  glow.frustumCulled = true
  return glow
}
