// Draws the ground of Westreach: squares of 96 metres, full detail round the
// traveller and coarser farther off, with a skirt round each that hides the
// seams between them.
import * as T from 'three'
import { n, smooth } from '../world/cove.ts'
import { project, surface } from '../world/grain.ts'
import { cobbleShader } from '../world/seasons.ts'
import { cragFrom, type Soil } from '../world/soil.ts'
import { grassExtent, grassViewer } from '../world/turf.ts'
import { exposed } from '../world/weather.ts'
import { area, aslant, cell, type Ground } from './ground.ts'
import { aboveTides, grows, wayDistance, type Cover } from './land.ts'

const side = 64, wide = side * cell
/** Cells between the points drawn, and the distance each serves to. */
const levels = [[1, 70], [2, 190], [4, 420], [8, Infinity]] as const

const colour = (hex: number) => new T.Color(hex)
// Few blades are drawn far off, so the ground itself has the colour of what
// grows on it.
const tints: Record<Exclude<Cover, 'sand'>, T.Color> = {
  field: colour(0x4c6426), heath: colour(0x55562c), moss: colour(0x626a30), birch: colour(0x485a28),
  marsh: colour(0x46532a), rock: colour(0x4c4a4c), sinter: colour(0xa79e8c),
}
const ling = colour(0x5c4030), straw = colour(0x8a7a40)
/** How much ling stains the ground, and how readily the grass withers. */
const stains: Partial<Record<Cover, readonly [ling: number, straw: number]>> = {
  field: [0, 0.35], heath: [0.7, 0.55], moss: [0.2, 0.2], birch: [0.2, 0.25], marsh: [0.3, 0.4],
}
// Where no blades are drawn the ground takes their place: as bright as they
// are, and in tussocks.
const grown = (kind: Soil) => `
 float bare = smoothstep(.3,1.,length(place.xz-grassViewer)/grassExtent);
 float green = smoothstep(.012,.045,max(vColor.r,vColor.g)-vColor.b)${kind === 'crag' ? '*(1.-crag)' : ''};
 float blur = length(fwidth(place.xz));
 float tussocks = .8*(cloudNoise(place.xz*.17)-.5)+.8*(cloudNoise(place.xz*.45)-.5)*(1.-smoothstep(.7,2.6,blur))+.6*(cloudNoise(place.xz*1.4)-.5)*(1.-smoothstep(.2,1.,blur));
 float tufts = texture2D(map,place.xz*vec2(.23,.19)).g/.7-1.;
 soil *= 1.+bare*green*(.95+1.2*tussocks+.9*tufts);`
// The land was laid down in beds of lava, six metres thick. In steep ground
// each is a wall of upright joints with a shelf of grass and scree over it,
// and water has cut gullies through them all. The broken faces of the shared
// rock (crag-map.ts) repeat, so they fade with distance and leave the beds.
const beds = `
 float stony = crag;
 if(crag>.01){
   float run = place.x+.4*place.z, away = length(vViewPosition);
   float level = (place.y+6.*cloudNoise(vec2(run*.012,3.3)))*.17;
   float bed = floor(level), part = level-bed, soft = max(.03,fwidth(level));
   float lip = .66+.3*cloudNoise(vec2(run*.13,bed*5.3));
   float shelf = smoothstep(lip-soft,lip+soft,part)*(1.-smoothstep(1.-soft,1.,part));
   float joints = mix(.5,cloudNoise(vec2(run*.9+bed*17.3,place.y*.09)),1.-smoothstep(.3,1.2,fwidth(run)));
   float gully = cloudNoise(vec2(run*.055,9.+place.y*.012)), beside = cloudNoise(vec2(run*.055+.09,9.+place.y*.012));
   vec3 wall = soil*(.5+.62*cloudHash(vec2(bed,4.7)))*(.45+1.1*joints)*(.72+.56*gully);
   vec3 ledge = mix(vec3(.078,.066,.048),vec3(.070,.092,.028),smoothstep(.34,.6,cloudNoise(vec2(run*.2,bed*3.1+1.))));
   soil = mix(soil,mix(wall,ledge,.88*shelf),crag);
   // No wall shines in the sun from far away, and no grass.
   stony *= (1.-shelf)*(1.-.92*smoothstep(30.,140.,away));
   rockSlope *= 1.-.7*smoothstep(15.,90.,away);
   rockSlope += crag*vec3(2.6*(beside-gully),-.9*shelf,0.);
 }`
const basalt = colour(0x4a484a), trodden = colour(0x57493c)
const literal = (hex: number) => `vec3(${colour(hex).toArray().map((v) => v.toFixed(4)).join(',')})`
// Black sand as far as the sea reaches. The tides have left loose stone on it
// in bands, and the turf ends over it in a worn edge of bare earth.
const strand = (kind: Soil) => `
 float fray = aboveTide+.5*(hollows-.5)+.2*(cloudNoise(place.xz*7.)-.5)*(1.-smoothstep(.12,.4,blur));
 float turf = smoothstep(-1.,1.,fray/max(.03,.8*fwidth(fray)));
 if(turf<1.){
   float bands = .5+.5*sin(place.y*7.5+3.*cloudNoise(place.xz*.07));
   float loose = smoothstep(0.,1.,.62*smoothstep(1.1,2.3,place.y)+.55*bands*smoothstep(.5,1.,place.y)+1.1*(cloudNoise(place.xz*.23)-.5)-.1);
   vec3 black = ${literal(0x2f2d2f)}, beach = mix(black,${literal(0x4a4743)},loose);
   // Stone by stone close up; farther off only their mean is left.
   float close = 1.-smoothstep(.05,.16,blur);
   if(close>0.){
     vec2 big = cobbles(place.xz*vec2(6.3,5.4)), small = cobbles(place.xz*vec2(14.7,12.9)+4.);
     vec2 pebble = mix(small,big,step(.6,fract(big.x*9.1))*smoothstep(.3,.42,big.y));
     vec3 stones = mix(vec3(.034,.033,.034),vec3(.178,.167,.153),pebble.x*pebble.x)*(.35+.8*pebble.y);
     beach = mix(beach,mix(black,stones,step(fract(pebble.x*7.3),loose)*smoothstep(.2,.42,pebble.y)),close);
   }
   beach = mix(beach,${literal(0x1c1b1d)},smoothstep(.6,0.,place.y));
   beach = mix(beach,${literal(0x4a484a)},smoothstep(.93,.63,up));
   beach = mix(beach,vec3(.041,.030,.021),smoothstep(-.42,-.08,fray))*grain.rgb;
   soil = mix(soil,beach,(1.-turf)${kind === 'crag' ? '*(1.-crag)' : ''});
 }`

/** The colour of what grows at a spot. */
export function tint(x: number, z: number, y: number, up: number, into: T.Color) {
  const kind = grows(x, z, y)
  into.copy(tints[kind])
  const stain = stains[kind]
  if (stain) {
    // The patches the tufts stand in (lawn in greens.ts).
    into.lerp(straw, stain[1] * smooth(0.25 + 1.2 * n(x * 0.11, z * 0.13)))
    into.lerp(ling, stain[0] * smooth(0.42 + 1.2 * n(x * 0.05, z * 0.05 + 8) + 0.4 * n(x * 0.2, z * 0.2)))
  }
  // The crests of the lava are bare; the moss lies in its hollows.
  if (kind === 'moss') into.lerp(basalt, 0.92 * smooth(0.36 + 1.5 * n(x * 0.13, z * 0.17 + 3) + 0.9 * n(x * 0.37, z * 0.33) + 2.6 * (0.93 - up)))
  into.lerp(basalt, smooth((0.93 - up) / 0.3))
  const way = wayDistance(x, z)
  if (way < 2.2) into.lerp(trodden, 0.85 * (1 - smooth((way - 0.45) / 1.1)))
  return into
}

/** A square with `n` to a side, and the skirt that hangs from its edge: its
 * points come after the others, side by side, each under the one that `rim`
 * gives. */
function topology(n: number) {
  const row = n + 1, skirt: number[] = []
  const rim = [(i: number) => i, (i: number) => i * row, (i: number) => n * row + i, (i: number) => i * row + n]
  rim.forEach((at, e) => {
    for (let i = 0; i < n; i++) {
      const a = at(i), b = at(i + 1), c = row * row + e * row + i, d = c + 1
      // Seen from both sides.
      skirt.push(a, b, c, b, d, c, a, c, b, b, c, d)
    }
  })
  return { n, row, skirt, rim, points: row * row + 4 * row }
}
// Every level has points of its own: the slope at each is that of the land as
// far as the next, or a wall between two of them would not be seen as steep.
const kinds = levels.map(([step]) => ({ step, ...topology(side / step) }))
const total = kinds.reduce((sum, k) => sum + k.points, 0)

export function terrain(ground: Ground) {
  const material = (['plain', 'crag'] as const).map((kind) => {
    const made = new T.MeshStandardMaterial({ ...surface('earth'), vertexColors: true, roughness: 0.95 })
    exposed(made, { terrain: kind, own: grown(kind) + (kind === 'crag' ? beds : '') + strand(kind) })
    // Grass and heath lie open to a low sun here. They do not shine as bare
    // soil would (wet sand, pools and rock keep their gloss). Farther off the
    // grain of the soil is smoothed to its mean, or its tiles would show side
    // by side.
    const soil = made.onBeforeCompile
    made.onBeforeCompile = (shader, renderer) => {
      soil.call(made, shader, renderer)
      Object.assign(shader.uniforms, { grassViewer, grassExtent })
      shader.vertexShader = 'attribute float tide; varying float aboveTide;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n aboveTide = tide;')
      shader.fragmentShader = 'varying float aboveTide; uniform vec2 grassViewer; uniform float grassExtent;\n' + shader.fragmentShader.replace('void main() {', cobbleShader + '\nvoid main() {').replace('#include <map_fragment>', `float distant = smoothstep(9.,38.,length(vViewPosition));
 vec4 grain = texture2D(map,vMapUv,9.*distant);
 diffuseColor *= grain;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness*grain.g;')
        .replace('#include <normal_fragment_maps>', `vec3 even = normal;
 #include <normal_fragment_maps>
 normal = normalize(mix(normal,even,distant));`).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
 float shine = mix(.18*(1.-distant),1.,max(pools,max(shore,${kind === 'crag' ? 'stony' : '0.'})));
 material.specularColor *= shine;
 material.specularF90 *= shine;`)
    }
    made.customProgramCacheKey = () => 'westreach-soil:' + kind
    return made
  })
  const root = new T.Group()
  root.name = 'westreach:ground'
  // No cart has been here: one empty lane serves every piece.
  const lane = new T.BufferAttribute(Float32Array.from({ length: total * 3 }, (_, i) => (i % 3 === 2 ? 0 : 9)), 3)
  const pieces: { mesh: T.Mesh; x: number; z: number; ranges: { start: number; count: number; crag: number }[]; level: number }[] = []

  function piece(pi: number, pj: number) {
    const { cols, rows, x0, z0 } = area, y = ground.y
    const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3), tide = new Float32Array(total)
    const up = new T.Vector3(), tone = new T.Color()
    let top = -Infinity, first = 0
    for (const { step, row, rim, points } of kinds) {
      for (let j = 0; j < row; j++)
        for (let i = 0; i < row; i++) {
          const ci = Math.min(cols - 1, pi * side + i * step), cj = Math.min(rows - 1, pj * side + j * step), at = first + j * row + i
          const x = x0 + ci * cell, z = z0 + cj * cell, h = y[cj * cols + ci]!
          const west = Math.max(0, ci - step), east = Math.min(cols - 1, ci + step), north = Math.max(0, cj - step), south = Math.min(rows - 1, cj + step)
          up.set((y[cj * cols + west]! - y[cj * cols + east]!) / ((east - west) * cell), 1, (y[north * cols + ci]! - y[south * cols + ci]!) / ((south - north) * cell)).normalize()
          top = Math.max(top, h)
          position.set([x, h, z], at * 3)
          up.toArray(normal, at * 3)
          tide[at] = aboveTides(x, z, h)
          // Deep under the tides nothing of it shows.
          if (tide[at]! < -4) tints.field.toArray(color, at * 3)
          else tint(x, z, h, up.y, tone).multiplyScalar(0.9 + 0.22 * n(x * 0.19, z * 0.19)).toArray(color, at * 3)
        }
      rim.forEach((from, e) => {
        for (let i = 0; i < row; i++) {
          const a = first + from(i), b = first + row * row + e * row + i
          for (const array of [position, normal, color]) array.copyWithin(b * 3, a * 3, a * 3 + 3)
          tide[b] = tide[a]!
          position[b * 3 + 1]! -= 3 + 3 * step
        }
      })
      // Deep water all over: nothing to see.
      if (top < -5) return
      first += points
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 3))
    geometry.setAttribute('color', new T.BufferAttribute(color, 3))
    geometry.setAttribute('tide', new T.BufferAttribute(tide, 1))
    geometry.setAttribute('cartLane', lane)
    project(geometry)
    // Bare rock is drawn with a shader of its own, so each level is sorted.
    const list: number[] = [], ranges: { start: number; count: number; crag: number }[] = []
    first = 0
    for (const { step, n, row, skirt, points } of kinds) {
      const plain: number[] = [], crag: number[] = []
      const triangle = (a: number, b: number, c: number) =>
        (Math.min(normal[a * 3 + 1]!, normal[b * 3 + 1]!, normal[c * 3 + 1]!) < cragFrom ? crag : plain).push(a, b, c)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = first + j * row + i, b = a + row, c = a + 1, d = b + 1
          const [ya, yb, yc, yd] = [position[a * 3 + 1]!, position[b * 3 + 1]!, position[c * 3 + 1]!, position[d * 3 + 1]!]
          // Far off no foot is set on it: there every square lies as the land does.
          if (step > 1 ? Math.abs(ya - yd) < Math.abs(yb - yc) : aslant(ya, yb, yc, yd)) triangle(a, b, d), triangle(a, d, c)
          else triangle(a, b, c), triangle(c, b, d)
        }
      for (let t = 0; t < skirt.length; t += 3) triangle(first + skirt[t]!, first + skirt[t + 1]!, first + skirt[t + 2]!)
      ranges.push({ start: list.length, count: plain.length, crag: crag.length })
      for (const i of plain) list.push(i)
      for (const i of crag) list.push(i)
      first += points
    }
    geometry.setIndex(new T.BufferAttribute(Uint16Array.from(list), 1))
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.receiveShadow = true
    mesh.renderOrder = 2
    root.add(mesh)
    pieces.push({ mesh, x: x0 + (pi + 0.5) * wide, z: z0 + (pj + 0.5) * wide, ranges, level: -1 })
  }
  return {
    root,
    /** Makes the pieces, one at a time. */
    *build() {
      for (let j = 0; j * side < area.rows - 1; j++)
        for (let i = 0; i * side < area.cols - 1; i++) {
          piece(i, j)
          yield
        }
    },
    update(x: number, z: number, detail = 1) {
      for (const p of pieces) {
        const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - wide / 2), Math.max(0, Math.abs(z - p.z) - wide / 2))
        const level = levels.findIndex(([, to]) => d < to * detail), next = level < 0 ? levels.length - 1 : level
        if (next === p.level) continue
        p.level = next
        const { start, count, crag } = p.ranges[next]!, g = p.mesh.geometry
        g.clearGroups()
        if (count) g.addGroup(start, count, 0)
        if (crag) g.addGroup(start + count, crag, 1)
      }
    },
    dispose() {
      for (const { mesh } of pieces) mesh.geometry.dispose()
      for (const m of material) m.dispose()
    },
  }
}
