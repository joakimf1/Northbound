// The fjord: a planar mirror over a swell, darker where gusts ruffle it, with
// the light of a low sun in its crests. Over the shoals along both harbours a
// second, transparent sheet of the same water shows the bed, the surge and
// the foam it leaves.
import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { late } from '../core/draw-order.ts'
import { sighted } from '../core/sighted.ts'
import { calmed } from '../seafaring/ice.ts'
import { day } from './daylight.ts'
import { vik } from './hrafnfjord.ts'
import { sample } from './region.ts'
import { rainfall } from './seasons.ts'
import { seaMap, waterMap } from './water-maps.ts'
import { swellShader } from './waves.ts'
import { windStrength } from './weather.ts'

/** The bed shows down to this depth. */
const clear = 2.4

const vertexShader = `
  attribute float bedHeight, calm, swellHere;
  uniform float iced;
  uniform mat4 textureMatrix;
  varying vec4 mirrorCoord;
  varying vec3 worldPosition;
  varying float shoreDepth;
  ${swellShader}
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    worldPosition = world.xyz;
    mirrorCoord = textureMatrix * world;
    vec3 displaced = position;
    displaced.z += swell(world.xz) * swellHere * (1.-iced*calm);
    shoreDepth = displaced.z - bedHeight;
    vec4 mvPosition = modelViewMatrix * vec4(displaced,1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <fog_vertex>
    vec4 worldPosition = world;
    #include <shadowmap_vertex>
  }`

const fragmentShader = `
  uniform sampler2D mirrorSampler, normalSampler, foamSampler;
  uniform vec3 sunColor, sunDirection, eye, waterColor;
  uniform float day, rainfall, inland;
  varying vec4 mirrorCoord;
  varying vec3 worldPosition;
  varying float shoreDepth;
  ${swellShader}
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <fog_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>

  // Slopes in x and y, height in z, of chop that runs with the wind.
  const vec2 downwind = vec2(.416,.909), crosswind = vec2(.909,-.416);
  vec3 chop(vec2 q, float span, float speed, float bias) {
    vec3 s = texture2D(normalSampler, q/span - vec2(0.,speed*swellTime/span), bias).xyz*2.-1.;
    return vec3(crosswind*s.x + downwind*s.y, s.z);
  }
  void main() {
    vec2 p = worldPosition.xz;
    vec3 toEye = eye - worldPosition;
    float away = length(toEye);
    vec3 view = toEye/away;
    float wind = clamp(windStrength,.45,2.9);
    vec2 q = vec2(dot(p,crosswind),dot(p,downwind));
    // Gusts ruffle some patches and leave others smooth.
    float gust = texture2D(normalSampler, q/vec2(210.,340.) - swellTime*.0042).z;
    gust = smoothstep(.34,.66,gust);
    vec3 broad = chop(q, 61., 2.7, 0.), middle = chop(q.yx*vec2(.94,1.)+q*.34, 17.3, 1.35, 0.);
    // Ripples and the drawn-out reflection only where they can be told.
    float close = 1.-smoothstep(28.,60.,away);
    vec3 fine = close>0. ? chop(q, 5.1, .62, -.6)*close : vec3(0.);
    vec2 ruffle = (broad.xy*.30 + middle.xy*.34)*(.55+.35*wind) + fine.xy*.30*(.25+.9*gust)*(.5+.4*wind);
    vec3 wave = swellSlope(p);

    // Local rain impacts perturb the mirror on the actual wave surface.
    vec2 ripple = vec2(0.);
    float reach = 1.-smoothstep(4.,17.,away);
    if(rainfall>.01 && reach>0.){
      vec2 cell = p*2.45;
      vec3 h = fract(floor(cell).xyx * vec3(.1031,.103,.0973));
      h += dot(h,h.yzx+33.33);
      h = fract((h.xxy+h.yzz)*h.zyx);
      float age = fract(swellTime*1.94+h.z);
      vec2 radial = fract(cell)-.5+.29*(h.xy-.5);
      float r = length(radial);
      float crest = (r-.32*age)*27.;
      ripple = radial/max(.02,r)*crest*exp(-crest*crest)
        * (1.-age)*rainfall*reach*.46;
    }
    vec2 tilt = ruffle - wave.yz*.95 + ripple;
    vec3 N = normalize(vec3(tilt.x,1.,tilt.y));

    // Far off the waves are smaller than a pixel. They still turn the sea
    // toward the eye, so it mirrors less of the sky than a flat one would.
    float unseen = smoothstep(9.,190.,away)*(.045+.035*wind)*(.6+.55*gust);
    float facing = max(dot(view,N),0.);
    facing += unseen*(1.-facing);
    float reflectance = .035 + .965*pow(1.-facing,5.);
    vec3 right = normalize(vec3(view.z,0.,-view.x));
    vec2 sway = vec2(dot(N.xz,right.xz), dot(N.xz,-normalize(view.xz+1.e-4)))*(.026+.40/max(away,1.6));
    vec2 at = mirrorCoord.xy/mirrorCoord.w + sway;
    vec3 sky = texture2D(mirrorSampler, at).rgb;
    // A ruffled surface draws reflections out toward the viewer.
    float smear = unseen*.30;
    if(away>14.) sky = mix(sky, .5*(texture2D(mirrorSampler, at+vec2(0.,smear)).rgb+texture2D(mirrorSampler, at-vec2(0.,smear*.7)).rgb), .6);
    // From far inland the band of sea shows only the tone of the sky.
    sky = mix(sky, airTint(vec3(0.,1.,0.)), inland)*.94;

    // The body of the water: dark, greener where light comes through a crest.
    float lit = getShadowMask();
    float lift = smoothstep(-.10,.19,wave.x+.05*middle.z);
    float through = pow(max(0.,dot(normalize(-view.xz+1.e-4),normalize(sunDirection.xz+1.e-4))),2.)*(1.-.6*sunDirection.y);
    vec3 body = waterColor*(.42+.50*facing+.28*lift);
    body += sunColor*lit*(vec3(.006,.036,.034)*max(sunDirection.y,0.) + vec3(.004,.056,.046)*lift*(.25+.75*through));

    // Sparks off the small facets, a long road of light toward a low sun.
    vec3 G = normalize(vec3(tilt.x+fine.x*.34,1.,tilt.y+fine.y*.34));
    vec3 H = normalize(sunDirection+view);
    float sharp = mix(560.,70.,smoothstep(8.,240.,away));
    float spark = pow(max(dot(G,H),0.),sharp)*(sharp+8.)*.016;
    vec3 light = sky*reflectance + sunColor*spark*lit*(.15+.85*reflectance*2.4);
    vec3 below = body*(1.-reflectance);

    #ifdef SHOAL
      float depth = max(shoreDepth,0.);
      // Light goes down and comes back up; the lower the view, the longer.
      float murk = exp(-depth*(1.05+.62/max(view.y,.2)));
      murk *= 1.-smoothstep(${(clear - 0.7).toFixed(2)},${clear.toFixed(2)},shoreDepth);
      float cover = 1.-(1.-reflectance)*murk;
      vec3 shallow = mix(body, vec3(.028,.13,.118)*(.06+.94*day)*(.55+.45*lit), .72*smoothstep(${clear.toFixed(2)},.4,depth));
      light += shallow*(1.-reflectance)*(1.-murk);
    #else
      float cover = 1.;
      light += below;
    #endif

    // Whitecaps: short streaks along the crests when it blows.
    float froth = 0.;
    if (wind > .95 && wave.x > .05) {
      float crest = smoothstep(.06,.16,wave.x+.04*middle.z)*smoothstep(.95,2.35,wind);
      vec2 lace = texture2D(foamSampler, q*vec2(.21,.44)-vec2(0.,.5*swellTime)).ba;
      froth = crest*mix(.13, smoothstep(.34,.62,lace.x*(.5+lace.y)), 1.-smoothstep(26.,90.,away));
    }
    #ifdef SHOAL
      // The surge runs up the beach, breaks and drains back, leaving bubbles.
      float beat = swellTime*1.05 + .23*p.x + 1.1*sin(p.x*.11) + .5*broad.z;
      float run = .5+.5*sin(beat);
      vec4 lace = texture2D(foamSampler, p*.31 + vec2(.02*sin(beat),.10*run));
      vec4 bubbles = texture2D(foamSampler, p.yx*.93 - vec2(.13*run,0.));
      float web = lace.b*.62+bubbles.b*.38, clump = lace.a;
      float line = .055+.17*run + .05*(clump-.5);
      // The leading edge, a trailing sheet that breaks up, and a low breaker.
      float lip = smoothstep(line+.075,line,depth)*smoothstep(line-.10,line-.02,depth);
      float sheet = smoothstep(line,line-.05,depth);
      float trail = smoothstep(.72,.16,depth)*(1.-run)*smoothstep(.46,.75,web+.25*(clump-.5));
      float roll = fract(beat*.159155+.18);
      float breaker = 1.-smoothstep(.0,.10,abs(depth-mix(1.05,.12,roll)-.12*(clump-.5)));
      breaker *= smoothstep(.0,.35,roll)*smoothstep(.30,.62,web*(.55+.7*clump))*smoothstep(.4,1.5,wind+.5);
      froth = max(froth, max(lip*(.42+.58*smoothstep(.22,.55,web)), .62*sheet*smoothstep(.36,.62,web)));
      froth = max(froth, max(.55*trail, .72*breaker));
      froth = min(froth,.94);
    #endif
    vec3 white = vec3(.70,.78,.77)*(.06+.94*day)*(.62+.38*lit);
    light = mix(light, white, froth);
    cover = mix(cover, 1., froth);
    gl_FragColor = vec4(light/max(cover,.02), cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`

/** Draws the fjord's mirror for a view that is about to be drawn. */
export type MirrorPass = (renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) => void

/** A coast the sea washes: where its fine grid lies, and what is under it. */
export interface Coast {
  /** Lines of the fine grid: eastings, and northings from the far side of the
   * water (south is +z). The surface runs on, flat, to `beyond`. */
  xs: readonly number[]
  zs: readonly number[]
  beyond(x: number, z: number): readonly [x: number, z: number]
  bed(x: number, z: number, column: number): number
  /** How much of the swell reaches a spot, and where winter ice stills it. */
  swell(x: number, z: number): number
  calm?(x: number, z: number): number
}

const between = (a: number, b: number, v: number) => T.MathUtils.smoothstep(v, a, b)
// Subdivide the playable shore only. The reflection camera stays planar.
// Keep the dense grid at both harbours. A pair of deep columns spans
// the crossing so it does not interpolate shoals over open water.
const fjordCoast: Coast = {
  xs: Array.from({ length: 144 + 3 + 96 + 1 }, (_, col) => (col <= 145 ? -108 + 1.5 * col : vik.x - 96 + 2 * (col - 147))),
  zs: Array.from({ length: 177 }, (_, row) => (row * 256) / 176 - 199),
  beyond: (x, z) => [x * 3 - 1700, -71 + (z + 71) * 15],
  bed: (x, z, col) => (col !== 145 && col !== 146 && z > -60 ? sample(x, z) : -8),
  swell(x, z) {
    const port = Math.min(Math.abs(x), Math.abs(x - vik.x) * 1.125)
    return (1 - between(80, 107, port)) * (1 - between(99, 127, Math.abs(z + 71)))
  },
  calm: calmed,
}

/** The surface off a coast: the deep, and the sheet over its shoals. */
export function seaSurface({ xs, zs, beyond, bed: bedAt, swell, calm: calmAt }: Coast) {
  // Planar water rotates by -90 degrees around X: negative local Y is world Z.
  const columns = xs.length - 1, rows = zs.length - 1, stride = columns + 1
  const positions: number[] = [], beds: number[] = [], swells: number[] = [], calms: number[] = [], indices: number[] = []
  zs.forEach((z, row) => xs.forEach((x, col) => {
    positions.push(x, -z, 0)
    beds.push(bedAt(x, z, col))
    swells.push(swell(x, z))
    calms.push(calmAt?.(x, z) ?? 0)
    if (!row || !col) return
    const d = row * stride + col, c = d - 1, b = d - stride, a = b - 1
    indices.push(a, c, b, c, d, b)
  }))
  // Join the edge of the detailed surface to a distant, flat perimeter.
  const perimeter = [
    Array.from({ length: stride }, (_, i) => i),
    Array.from({ length: rows + 1 }, (_, i) => i * stride + columns),
    Array.from({ length: stride }, (_, i) => rows * stride + columns - i),
    Array.from({ length: rows + 1 }, (_, i) => (rows - i) * stride),
  ]
  for (const edge of perimeter) {
    const first = positions.length / 3
    for (const index of edge) {
      const [x, z] = beyond(positions[index * 3]!, -positions[index * 3 + 1]!)
      positions.push(x, -z, 0)
      // The distant skirt stays deep and flat.
      beds.push(-8)
      swells.push(0)
      calms.push(0)
    }
    for (let i = 0; i < edge.length - 1; i++)
      indices.push(edge[i]!, edge[i + 1]!, first + i, edge[i + 1]!, first + i + 1, first + i)
  }
  // Triangles over the shoals go into a sheet of their own. It is drawn after
  // everything solid, so the bed is there to be seen.
  const deepIndex: number[] = [], shoalIndex: number[] = []
  for (let i = 0; i < indices.length; i += 3) {
    const corner = indices.slice(i, i + 3), top = Math.max(...corner.map((k) => beds[k]!))
    ;(top > -clear ? shoalIndex : deepIndex).push(...corner)
  }
  const deep = new T.BufferGeometry(), shoal = new T.BufferGeometry()
  for (const [name, values, size] of [
    ['position', positions, 3],
    ['normal', positions.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3],
    ['bedHeight', beds, 1],
    ['swellHere', swells, 1],
    ['calm', calms, 1],
  ] as const) {
    const attribute = new T.Float32BufferAttribute(values, size)
    deep.setAttribute(name, attribute)
    shoal.setAttribute(name, attribute)
  }
  deep.setIndex(deepIndex)
  shoal.setIndex(shoalIndex)
  return { deep, shoal }
}
export type SeaSurface = ReturnType<typeof seaSurface>

export function sea(sun: T.Vector3) {
  const water = new Water(new T.PlaneGeometry(4000, 4000), {
    textureWidth: 512,
    textureHeight: 384,
    waterNormals: seaMap(),
    sunDirection: sun.clone(),
    sunColor: 0xffdcaa,
    waterColor: 0x0e3846,
    fog: true,
  })
  const home = seaSurface(fjordCoast)
  water.geometry.dispose()
  water.geometry = home.deep
  const { material } = water
  Object.assign(material.uniforms, {
    foamSampler: { value: waterMap() },
    swellTime: material.uniforms.time!,
    windStrength,
    day,
    rainfall,
    inland: { value: 0 },
    iced: { value: 0 },
  })
  material.vertexShader = vertexShader
  material.fragmentShader = fragmentShader
  water.rotation.x = -Math.PI / 2
  water.renderOrder = late.sea

  const clearWater = new T.ShaderMaterial({
    name: 'Shoal',
    vertexShader,
    fragmentShader,
    defines: { SHOAL: '' },
    uniforms: material.uniforms,
    lights: true,
    fog: true,
    transparent: true,
  })
  const shallows = new T.Mesh(home.shoal, clearWater)
  shallows.name = 'sea:shoal'
  // Before the spray, the wakes and the mist.
  shallows.renderOrder = -1
  shallows.layers.set(1)
  shallows.receiveShadow = water.receiveShadow
  water.add(shallows)
  // The mirror is drawn ahead of the picture, not in the middle of it: many
  // cards would have to put the half-drawn picture aside and fetch it back.
  const reflect = water.onBeforeRender as unknown as MirrorPass
  const shown = [sighted(water), sighted(shallows)]

  // The same sea off another coast (src/westreach/), and back home.
  water.userData.coast = (surface: SeaSurface = home) => {
    water.geometry = surface.deep
    shallows.geometry = surface.shoal
  }
  // Reuse the mirror between refreshes only while its projection is fixed.
  // Animated water normals still advance every frame.
  const view = new T.Matrix4(),
    projection = new T.Matrix4(),
    lens = new T.Vector3()
  let previous = -Infinity,
    hidden = 0
  water.userData.hz = 30
  const mirror: MirrorPass = (renderer, scene, camera) => {
    if (!water.visible || material.uniforms.inland!.value >= 1) {
      hidden = 0
      return
    }
    // While hills, houses or trees hide all of the fjord, now and then is
    // enough to have something to show when it comes into view.
    const jumped = lens.distanceTo(camera.position) > 3
    lens.copy(camera.position)
    if (shown.map((shows) => shows()).some(Boolean) || jumped) hidden = 0
    if (hidden++ % 45) return
    const now = performance.now()
    const still =
      view.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix)
    // Far inland the fjord is a thin band in the distance: refresh its
    // reflection a few times a second even while the camera moves.
    const distant = water.userData.distant === true
    if ((still || distant) && now - previous < 1000 / (distant ? 8 : water.userData.hz))
      return
    view.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    previous = now
    reflect(renderer, scene, camera)
  }
  return { water, mirror }
}

