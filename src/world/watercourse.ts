import { stone as riverRock } from './fjord-forms.ts'
import * as T from 'three'
import { creek, random, smooth } from './cove.ts'
import { river, spring } from './ecology.ts'
import { regionHeight } from './region.ts'
import { tame } from '../core/brightest.ts'
import { day } from './daylight.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { project, surface } from './grain.ts'
import { exposed, windStrength } from './weather.ts'
import { waterMap } from './water-maps.ts'
import { cover } from './seasons.ts'

export const sprayBudget = { value: 128 }
const cascade = [224, 294]

// Fractured shelves frame the water where the channel crosses steep ground.
// Each drop is a single batch, culled separately from the full-length stream.
function shelves(z: number, span: number) {
  const rng = random(z+19)
  const parts = []
  const slate = new T.Color(0x74706f), moss = new T.Color(0x6d7750)
  for (const side of [-1,1]) {
    for (let i=0; i<13; i++) {
      const along = z - .35 + (i+rng())/13 * (span+.8)
      const edge = 1.74 + rng()*1.44
      const x = creek(along) + edge*side
      const y = regionHeight(x,along)
      const stone = riverRock(i+side,6)
      const p = stone.attributes.position!
      const colours = []
      const width = (.69 + rng()*1.14) * (.68+.32*smooth(i/4))
      const height = .35 + rng()*.72
      const tilt = rng()*.38-.13
      for (let j=0; j<p.count; j++) {
        const u = p.getX(j), v = p.getY(j), w = p.getZ(j)
        // Warp by position so coincident face vertices stay watertight.
        const scale = 1 + .09*Math.sin(6*u+3*v+w)
        p.setXYZ(j, u*width*scale, (v+tilt*u)*height, w*(.49+.26*width)*scale+v*.27)
        const colour = slate.clone().lerp(moss,smooth(v)*.8)
        colour.multiplyScalar(.72+.35*scale+.18*v)
        colours.push(...colour.toArray())
      }
      stone.translate(x,y-.27,along)
      stone.setAttribute('color',new T.Float32BufferAttribute(colours,3))
      parts.push(stone)
    }
  }
  const geometry = mergeGeometries(parts)!
  geometry.computeVertexNormals()
  const rock = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 })
  exposed(rock,{rock:true, damp:.54, wetRoughness:.31, poolLight:.08})
  const outcrop = new T.Mesh(geometry,rock)
  outcrop.layers.set(1)
  outcrop.receiveShadow = true
  return outcrop
}

function spray(time: T.IUniform<number>, z: number, strength: number) {
  const rng = random(z), geometry = new T.BufferGeometry()
  const seeds = [], positions = []
  for (let i = 0; i < 224; i++) {
    positions.push((rng() - .5) * 2.28, .04, -.31 * rng())
    seeds.push(rng(), rng(), rng(), i % 5 === 0 ? 1 : 0)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 4))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 1, -1), 5)
  const viewport = { value: 1 }
  const mist = new T.Points(geometry, new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, day, viewport, windStrength, strength: { value: strength } },
    vertexShader: `
      attribute vec4 seed;
      uniform float time,viewport,strength,windStrength;
      varying float alpha,haze;
      void main(){
        haze = seed.w;
        float speed = (1.5+seed.y*3.25)*strength;
        float life = mix(2.*speed/9.81,1.9+seed.z,haze);
        float age = fract(time/life+seed.x);
        float t = age*life;
        vec3 p = position;
        p.z -= t*(.3+seed.z)*strength;
        p.x += (seed.z-.5)*1.6*t + windStrength*.21*t*haze;
        p.y += mix(speed*t-4.905*t*t,t*(.31+seed.y*.54)*strength,haze);
        vec4 mv = modelViewMatrix*vec4(p,1.);
        float size = mix(.012+.042*seed.z,.54+age*1.74,haze);
        gl_PointSize = clamp(size*viewport*projectionMatrix[1][1]/max(.1,-2.*mv.z),1.,210.);
        alpha = mix(.84,.052,haze)*sin(age*3.14159)*(1.-smoothstep(19.,55.,-mv.z))*smoothstep(.7,2.2,-mv.z);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float day;
      varying float alpha,haze;
      void main(){
        vec2 d = gl_PointCoord*2.-1.;
        float a = 1.-smoothstep(.0,1.,dot(d,d));
        gl_FragColor = vec4(mix(vec3(.62,.70,.74),vec3(.50,.58,.66),haze)*(.07+.93*day),alpha*a*mix(1.,a,haze));
        #include <colorspace_fragment>
      }`,
  }))
  const size = new T.Vector2()
  mist.onBeforeRender = renderer => {
    viewport.value = renderer.getDrawingBufferSize(size).y
    geometry.setDrawRange(0, sprayBudget.value)
  }
  mist.position.set(creek(z), river(z), z)
  mist.layers.set(1)
  return mist
}

/** Stream surface: quads across, and rows along each metre. */
export const across = 10,
  rows = 2

// Boulders that stand in the current, each with a cushion of water above
// it and a wake below. They keep clear of the bridge, the log and the fords.
const crossings = [2, 16, 21, 40, 61, 150] as const
export const boulders = (() => {
  const rng = random(6151),
    out: { x: number; z: number; size: number }[] = []
  for (let z = 9; z < spring - 6; z += 2.4 + rng() * 5) {
    if (crossings.some((c) => Math.abs(c - z) < 3.4)) continue
    if (cascade.some((c) => z > c - 1.6 && z < c + 6)) continue
    const side = rng() < 0.5 ? -1 : 1
    out.push({
      x: creek(z) + side * (0.25 + rng() * 1.05),
      z,
      size: 0.13 + 0.22 * rng() ** 1.6,
    })
  }
  return out
})()
/** Broken water around the boulders at a point of the surface, 0–1. */
export function wake(x: number, z: number) {
  let most = 0
  for (const b of boulders) {
    const below = b.z - z // The current runs toward the fjord, −z.
    if (below < -0.9 || below > 3.4) continue
    const off = Math.abs(x - b.x)
    const cushion = 1 - smooth((Math.hypot(off, below) - b.size * 0.7) / (b.size + 0.3))
    const trail =
      below > 0
        ? (1 - smooth((Math.abs(off - b.size * (0.6 + below * 0.28)) - 0.05) / 0.26)) *
          (1 - below / 3.4)
        : 0
    most = Math.max(most, cushion, trail * 0.85)
  }
  return most
}

function streamBoulders() {
  const mesh = new T.InstancedMesh(
    riverRock(5, true),
    new T.MeshStandardMaterial({ color: 0x6d675d, roughness: 0.94 }),
    boulders.length,
  )
  exposed(mesh.material, { rock: true, damp: 0.62, wetRoughness: 0.24, poolLight: 0.06 })
  const dummy = new T.Object3D()
  boulders.forEach(({ x, z, size }, i) => {
    dummy.position.set(x, river(z) - size * 0.32, z)
    dummy.rotation.set(0.2 * Math.sin(i), i * 2.4, 0.16 * Math.cos(i * 3))
    dummy.scale.set(size * 1.15, size * 0.95, size * 1.3)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.receiveShadow = true
  mesh.layers.set(1)
  return mesh
}

/** Two copies of a scrolling pattern, half a cycle apart, never stretch. */
const flowShader = `
  uniform sampler2D waterMap;
  uniform float flowTime;
  vec4 flowing(vec2 uv, vec2 velocity, float cycle){
    float a = fract(flowTime/cycle), b = fract(a+.5);
    vec4 first = texture2D(waterMap, uv+velocity*(a-.5)*cycle);
    vec4 second = texture2D(waterMap, uv+velocity*(b-.5)*cycle+vec2(.37,.61));
    return mix(first, second, abs(1.-2.*a));
  }`

/** Which way the water runs along z, where it slackens from its middle, how
 * quick it is, the colour and thickness of its body, and the brightest glint
 * of the sun in it. */
interface Current {
  toward?: 1 | -1
  wide?: number
  pace?: number
  body?: string
  murk?: number
  glint?: number
}
/** Clear running water over the real bed, lit by the scene's own lights. The
 * geometry gives `flow` (metres from the middle, depth, drop per metre, how
 * close a fall lands) and `broken` (white water round boulders). */
export function streamWater(time: T.IUniform<number>, { toward = -1, wide = 1.7, pace = 1, body = '.030,.062,.052', murk = 1, glint = 1.6 }: Current = {}) {
  const material = new T.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    // The shader writes its own coverage: reflections and foam add light,
    // the clear part lets the bed through.
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { waterMap: { value: waterMap() }, flowTime: time, cover })
    shader.vertexShader =
      'attribute vec4 flow; attribute float broken; varying vec4 current; varying vec3 at; varying float rough;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         current = flow; at = position; rough = broken;`,
      )
    shader.fragmentShader =
      `varying vec4 current; varying vec3 at; varying float rough;
       uniform vec3 cover;
       ${flowShader}
       vec3 ripple; float foam, seen, clear, facing;
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          float x = current.x, depth = current.y;
          float steep = smoothstep(.10,.55,current.z), fall = smoothstep(.5,1.6,current.z);
          // Fast in the middle, slow along the banks, faster where it drops.
          float speed = (.55+.95*(1.-smoothstep(.2,${wide.toFixed(2)},abs(x))))*(1.+2.2*steep)*${pace.toFixed(2)};
          vec2 run = vec2(0.,${(-toward).toFixed(1)}*speed);
          vec4 wide = flowing(vec2(x,at.z)*.23, run*.23, 2.6);
          vec4 fine = flowing(vec2(x+.21*wide.a,at.z)*.71, run*.71, 1.3);
          vec4 thread = flowing(vec2(x*.95,at.z*.34), run*.34, 1.7);
          // Quick shallows alternate with quiet pools.
          float riffle = smoothstep(.46,.68,texture2D(waterMap,vec2(.13,at.z*.021)).a);
          float lively = .32+.75*riffle+1.1*steep+.9*rough+1.2*current.w;
          vec2 slope = ((wide.rg-.5)*.62+(fine.rg-.5)*.85)*lively;
          ripple = normalize(vec3(slope.x,1.,slope.y+current.z*.5));
          vec3 toEye = normalize(cameraPosition-at);
          facing = max(dot(toEye,ripple),.04);
          float path = max(depth,0.)/max(facing,.3);
          vec3 through = exp(-path*vec3(2.5,1.25,1.4)*${murk.toFixed(2)});
          clear = dot(through,vec3(.3,.5,.2));
          float cover0 = .10*riffle+.62*rough+.5*steep+.95*current.w+.5*fall
            +.32*(1.-smoothstep(.03,.13,depth))*(.4+riffle);
          float lace = .56*fine.b+.44*thread.b*(.5+thread.a);
          foam = smoothstep(1.-cover0,1.45-cover0,lace+.12*fine.a) * min(1.,cover0*2.2);
          foam = max(foam, fall*smoothstep(.30,.62,thread.a*.7+.4*fine.b));
          // Thin water at the edge soaks into the gravel without a line.
          seen = smoothstep(.0,.055,depth+.03*(fine.a-.5));
          vec3 body = vec3(${body})*(1.-clear);
          diffuseColor.rgb = mix(body, mix(vec3(.74,.80,.82),vec3(.34,.41,.43)*(.5+lace),fall), foam);
          `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = mix(.09,.8,foam);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal = normalize((viewMatrix*vec4(ripple,0.)).xyz);',
        )
        .replace(
          '#include <opaque_fragment>',
          `
          float mirror = (.02+.98*pow(1.-facing,5.))*(1.-foam);
          vec3 bounce = reflect(-toEye,ripple);
          bounce.y = abs(bounce.y);
          vec3 sky = mix(airTint(bounce),airHaze*vec3(.30,.50,.82),smoothstep(.06,.7,bounce.y));
          // Banks and spruces stand around most of the stream.
          sky *= mix(vec3(.20,.27,.22),vec3(1.),smoothstep(.16,.88,bounce.y+.34*(wide.a-.5)));
          vec3 seenLight = reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
          vec3 light = seenLight/max(diffuseColor.rgb,vec3(.004));
          // Sunlight gathered by the ripples plays on the shallow bed.
          float net = pow(max(0.,1.-abs(fine.b-.52)*2.6),3.)*riffle;
          vec3 bedLight = light*vec3(.050,.046,.030)*net*clear*(1.-foam)*smoothstep(.03,.2,depth);
          // A single ripple can catch the whole sun; keep it a spark, not a lamp.
          outgoingLight = seenLight+${glint ? `min(totalSpecular,vec3(${glint.toFixed(1)}))` : 'totalSpecular'}*(1.-foam)+sky*mirror+bedLight;
          ${tame}
          float opacity0 = 1.-(1.-foam)*(1.-mirror)*clear;
          gl_FragColor = vec4(outgoingLight*seen,opacity0*seen);
          `,
        )
        .replace(
          '#include <fog_fragment>',
          `#ifdef USE_FOG
           gl_FragColor.rgb = mix(gl_FragColor.rgb,
             linearToOutputTexel(vec4(airTint(normalize(vAirOffset)),1.)).rgb*gl_FragColor.a,
             airAmount(vAirOffset));
           #endif`,
        )
  }
  // What the shader is written for is part of its text, not of the function's.
  material.customProgramCacheKey = () => ['running-water', toward, wide, pace, body, murk, glint].join()
  return material
}

// Falling sheets: water leaves the lip level and drops freely, so the
// pattern is fixed to the drop of water, not to the rock behind it. Three
// ragged sheets with different throws give the fall its depth.
function falls(time: T.IUniform<number>, z: number, run: number, height: number, wide: number) {
  const lip = z + run,
    top = river(lip)
  const position = [], sheet = [], normals = [], index = []
  const w = 10, h = 12
  for (let layer = 0; layer < 3; layer++) {
    const reach = run * [0.72, 0.95, 1.16][layer]!
    const base = position.length / 3
    for (let j = 0; j <= h; j++)
      for (let i = 0; i <= w; i++) {
        const t = j / h,
          u = (i / w) * 2 - 1
        const half = wide * (0.72 + 0.42 * t) * [1.05, 0.9, 0.66][layer]!
        const Z = lip + 0.25 - (reach + 0.25) * t
        position.push(
          creek(Z) + u * half + 0.07 * Math.sin(9 * t + layer * 2 + u * 4),
          top + 0.05 + 0.05 * layer * Math.sin(Math.PI * Math.min(1, t * 2)) - height * t * t,
          Z,
        )
        const drop = new T.Vector3(u * 0.5, reach, -2 * height * t).normalize()
        normals.push(drop.x, Math.abs(drop.y), -Math.abs(drop.z) - 0.2)
        sheet.push(u, t, layer)
        if (i && j) {
          const a = base + j * (w + 1) + i,
            b = a - w - 1
          index.push(b - 1, a - 1, b, b, a - 1, a)
        }
      }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('sheet', new T.Float32BufferAttribute(sheet, 3))
  geometry.setIndex(index)
  const seconds = Math.sqrt((2 * height) / 9.81)
  const material = new T.MeshLambertMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { waterMap: { value: waterMap() }, flowTime: time })
    shader.vertexShader =
      'attribute vec3 sheet; varying vec3 drop;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n drop = sheet;')
    shader.fragmentShader =
      'varying vec3 drop; uniform sampler2D waterMap; uniform float flowTime;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          float born = flowTime-drop.y*${seconds.toFixed(3)}+drop.z*3.7;
          float side = drop.x*${(wide * 0.42).toFixed(3)}+drop.z*.31;
          vec4 cord = texture2D(waterMap,vec2(side,born*.21));
          vec4 fine = texture2D(waterMap,vec2(side*3.1+.08*cord.a,born*.83));
          // Glassy at the lip, torn into white threads and beads further down.
          float torn = smoothstep(.02,.45,drop.y);
          float body = .62*cord.a+.38*fine.a;
          float white = smoothstep(.36,.98,body+.34*fine.b*torn);
          float rim = 1.-smoothstep(.55+.28*cord.a,1.,abs(drop.x));
          float holes = smoothstep(mix(.12,.42,torn)+.08*drop.z,mix(.44,.70,torn)+.08*drop.z,body+.16*fine.b);
          diffuseColor.rgb = mix(vec3(.09,.17,.18),vec3(.60,.66,.69),mix(.25,1.,torn)*white);
          diffuseColor.a = rim*holes*(.86-.20*drop.z)*(1.-.35*smoothstep(.86,1.,drop.y));
          `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
           normal = normalize(vNormal+(viewMatrix*vec4((cord.r-.5)*1.7+(fine.r-.5)*.8,(fine.g-.5)*.5,0.,0.)).xyz);`,
        )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  return mesh
}

export function stream(time: T.IUniform<number>) {
  const geometry = new T.BufferGeometry()
  const points = [], flow = [], broken = [], indices = []
  for (let i = 0; i <= spring * rows; i++) {
    const z = i / rows
    const drop = river(z + .5) - river(z - .5)
    // White at the foot of each fall, thinning out over the pool below.
    const impact = Math.max(...cascade.map(b =>
      z > b - .3 ? 1 - smooth(Math.abs(z-b+.32)/2.5) : Math.exp((z-b+.3)/2.6)))
    const level = river(z)
    for (let j = 0; j <= across; j++) {
      const offset = (j / across - .5) * 3.8
      const x = creek(z) + offset
      const bed = regionHeight(x,z)
      const height = j === 0 || j === across ? Math.min(level,bed-.04) : level
      const a = points.length / 3, b = a - across - 1
      points.push(x, height, z)
      flow.push(offset, height - bed, drop, impact)
      broken.push(wake(x, z))
      if (i && j) indices.push(b-1,a-1,b, b,a-1,a)
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('flow', new T.Float32BufferAttribute(flow,4))
  geometry.setAttribute('broken', new T.Float32BufferAttribute(broken,1))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const channel = new T.Mesh(geometry, streamWater(time))
  channel.receiveShadow = true
  cascade.forEach((z, i) => channel.add(spray(time,z,i ? .57 : 1)))
  channel.add(shelves(224,3),shelves(294,5),streamBoulders())
  channel.add(falls(time,224.1,3.0,4.95,1.45),falls(time,294.6,2.9,1.12,1.3))
  return channel
}
