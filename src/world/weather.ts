import { below } from '../hollows/layout.ts'
import { cragMap } from './crag-map.ts'
import { boulderShader, advanceCover, cover, rainfall, soilShader, cobbleShader, poolShader } from './seasons.ts'
import { setAir } from './air.ts'
import type { Soil } from './soil.ts'
import { mistLayer, morningMist } from './mist.ts'
import { moon, rotation, aurora, moonAt } from './night.ts'
import { day, lamps, rays, sunLevels, celestialDirection } from './daylight.ts'
import * as T from 'three'
import { WorldClock } from '../simulation/calendar.ts'
import { Climate, conditions, type Sky } from './climate.ts'
import { skyAbove } from '../simulation/weather.ts'
import { stormSound } from './storm-sound.ts'
import { random, creek, creekLevel } from './cove.ts'
import { roofsNear, sheltered, underSkyShader } from './roofs.ts'
import { regionHeight } from './region.ts'
import { river } from './ecology.ts'

export const snowOnGround={value:false}
export const wildlifeActivity = { value: 0 }
export const windStrength = { value: 1 },
  skyCover = { value: 0 },
  windTime = { value: 0 },
  wetness = { value: 0 }
/** Where the traveller is when that is not Hrafnfjord: the training course,
 * or another land (src/westreach/). */
export interface Elsewhere {
  /** What the rain falls on. */
  ground(x: number, z: number): number
  /** How close birds and night sounds, the shore and running water are, 0–1. */
  life: number
  shore: number
  stream: number
}
export const onCourse: Elsewhere = { ground: () => 0.9, life: 0, shore: 0, stream: 0 }

export function weather(
  scene: T.Scene,
  light: T.DirectionalLight,
  clock: WorldClock,
  sun: T.Vector3,
  water: T.Mesh<T.BufferGeometry, T.ShaderMaterial>,
) {
  const selector = document.querySelector<HTMLSelectElement>('#weather')!
  for (const name of Object.keys(conditions))
    selector.add(new Option(name, name))
  const climate = new Climate(),
    sound = stormSound()
  const rng = random(4217),
    rainGeo = new T.BufferGeometry()
  const points = new Float32Array(2100 * 6)
  rainGeo.setAttribute(
    'position',
    new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage),
  )
  const drops = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({
      color: 0xc4ddf3,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  )
  const flakes = new T.Points(
    rainGeo,
    new T.PointsMaterial({
      size: 0.05,
      color: 0xf6fcff,
      transparent: true,
      depthWrite: false,
    }),
  )
  // A flake is a soft tuft, not the square of a point, and one that drifts
  // up to the eye dissolves.
  flakes.material.onBeforeCompile = (s) => {
    s.vertexShader = 'varying float away;\n' + s.vertexShader.replace(
      '#include <fog_vertex>',
      `#include <fog_vertex>
 away=smoothstep(.45,1.5,-mvPosition.z);`,
    )
    s.fragmentShader = 'varying float away;\n' + s.fragmentShader.replace(
      '#include <map_particle_fragment>',
      'diffuseColor.a*=away*(1.-smoothstep(.16,.5,length(gl_PointCoord-.5)));',
    )
  }
  const rings = new T.InstancedMesh(
    new T.RingGeometry(0.78, 1, 10).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xb5d9ee,
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
    110,
  )
  const dummy = new T.Object3D()
  for (const mesh of [drops, flakes, rings]) {
    mesh.frustumCulled = false
    mesh.layers.set(1)
    scene.add(mesh)
  }
  const seeds = Array.from(
    { length: 2100 },
    () => [rng() * 20, rng() * 15, rng() * 20] as const,
  )
  const hemi = scene.children.find(
    (o) => o instanceof T.HemisphereLight,
  ) as T.HemisphereLight
  const fill = scene.children.find(
    (o) => o instanceof T.DirectionalLight && o !== light,
  ) as T.DirectionalLight
  const newDawn = new T.Color(0xffc69b),
    dusk = new T.Color(0xffad72),
    nightSky = new T.Color(0x86aef5),
    nightGround = new T.Color(0x56607a)
  const fog = scene.fog as T.FogExp2
  const mistOver = mistLayer()
  let t = 0,
    fall = 0,
    drift = 0,
    flash = 0,
    next = 0
  const wrap = (x: number, w: number) => x - Math.floor(x / w) * w
  return (
    dt: number,
    p: { x: number; y: number; z: number },
    away?: Elsewhere,
  ) => {
    t += dt
    const solar = clock.sun
    const fraction = clock.date.dayFraction
    const dawn = morningMist(fraction, solar.elevation)
    dusk
      .set(0xff9666)
      .lerp(newDawn, 0.5 + 0.5 * Math.sin(fraction * 2 * Math.PI))
    const lunar = moonAt(clock.state.seconds)
    moon.value.copy(lunar.direction)
    rotation.value = (clock.state.seconds * Math.PI) / 43200
    aurora.value =
      (0.65 + 0.35 * Math.cos(clock.date.dayNumber * 2.7)) *
      (clock.date.season === 'summer' ? 0.28 : 1)
    const levels = sunLevels(solar.elevation)
    day.value = levels.daylight
    lamps.value = levels.lamps
    sun.copy(celestialDirection(solar.direction))
    const target =
      selector.value === 'Auto'
        ? skyAbove(clock.state.seconds, p.y)
        : (selector.value as Sky)
    climate.advance(target, dt, selector.value !== 'Auto')
    const [cloud, mist, rain, snow, wind] = climate.values as [
      number,
      number,
      number,
      number,
      number,
    ]
    const gust =
      wind * (1 + 0.23 * Math.sin(t * 1.8) + 0.14 * Math.cos(t * 3.7))
    windStrength.value = 0.6 + gust * 1.8
    windTime.value += dt * (0.61 + gust * 2.3)
    skyCover.value = cloud
    wetness.value = climate.wet
    advanceCover(clock.date.season, snow, rain, dt)
    snowOnGround.value=snow>.28 || (selector.value==='Auto' && clock.date.season==='winter')
    const strike = target === 'Storm' && cloud > 0.7 && t > next
    if (strike) {
      flash = 1
      next = t + 8 + 15 * rng()
    }
    flash *= Math.exp(-dt * 5)
    wildlifeActivity.value =
      day.value *
      (1 - cloud) *
      (1 - rain) *
      (clock.date.season === 'winter' ? 0 : 1)
    sound(gust, rain, strike, {
      night: (away?.life ?? 1) * (1 - day.value) * (1 - cloud),
      life: (away?.life ?? 1) * wildlifeActivity.value,
      shore: away?.shore ?? 1 - T.MathUtils.smoothstep(p.z, 6, 25),
      stream:
        away ? away.stream : p.z < 2 || p.z > 354
          ? 0
          : 1 - T.MathUtils.smoothstep(Math.abs(p.x - creek(p.z)), 2, 13),
    })
    rays.value = levels.direct * (1 - cloud)
    light.intensity =
      levels.direct * (3.05 - 1.2 * levels.warmth) * (1 - cloud * 0.82) +
      flash * 5
    light.color.set(0xfff4e0).lerp(dusk, levels.warmth)
    const moonlight =
      lunar.lit *
      T.MathUtils.smoothstep(moon.value.y, 0, 0.22) *
      (1 - day.value) *
      (1 - cloud)
    const lunarKey = solar.elevation < 0
    if (lunarKey) {
      light.color.set(0x98bcff)
      light.intensity = 1.25 * moonlight + flash * 5
    }
    light.userData.direction = lunarKey ? moon.value : sun
    water.material.uniforms.sunDirection!.value.copy(light.userData.direction)
    // Twilight keeps the sky's light on the ground after the sun is gone.
    // At night it is blue, and stronger under an open sky.
    const dark = 1 - day.value
    hemi.color.set(0xbcd8ff).lerp(nightSky, dark)
    hemi.groundColor.set(0x968374).lerp(nightGround, dark)
    hemi.intensity =
      0.62 +
      dark * (0.2 + 0.4 * (1 - cloud) + 0.55 * moonlight) +
      (1.03 - 0.3 * levels.warmth) * day.value +
      1.7 * day.value * (1 - day.value)
    fill.intensity = 0.15 + 0.48 * day.value
    water.material.uniforms
      .sunColor!.value.copy(light.color)
      .multiplyScalar(lunarKey ? moonlight * 0.9 : rays.value)
    water.material.uniforms
      .waterColor!.value.set(0x0e3846)
      .multiplyScalar(0.19 + 0.81 * day.value)
    fog.color.copy(
      setAir(
        {
          daylight: day.value,
          warmth: levels.warmth,
          direct: levels.direct,
          moonlight,
          cloud,
          mist,
          dawn,
        },
        // The afterglow stays where the sun went down.
        day.value > 0.01 ? sun : light.userData.direction,
      ),
    )
    mistOver(p.x, p.z, away ? 0 : Math.min(0.66, dawn * 0.64 + mist * 0.48), windTime.value * 0.05, dt)
    if (!away && below(p)) {
      flakes.visible = drops.visible = rings.visible = false
      return
    }
    const snowy = snow > rain,
      amount = Math.max(snow, rain)
    drops.visible = !snowy && amount > 0.015
    flakes.visible = snowy && amount > 0.015
    rings.visible = rain > 0.08
    if (amount <= 0.015) return
    const count = Math.floor(2100 * amount)
    drops.material.opacity = (.18 + .31 * day.value) * Math.min(1, amount * 4)
    flakes.material.opacity = .36 + .56 * day.value
    rainGeo.setDrawRange(0, count * 2)
    fall += dt * (snowy ? 1.35 : 15)
    drift += dt * gust * 5
    const over = away ? [] : roofsNear(p.x, p.z)
    for (let i = 0; i < count; i++) {
      const [a, b, c] = seeds[i]!
      // Smaller flakes tumble independently. Rain streaks follow the same
      // horizontal wind direction as the trees, with varied exposure lengths.
      const sway = snowy ? .34 * Math.sin(t * 1.8 + b) : 0
      const x = p.x + wrap(a + drift * .89 + sway - p.x, 20) - 10,
        y = p.y + wrap(b - fall, 15) - 2,
        z = p.z + wrap(c + drift * .46 - sway - p.z, 20) - 10
      const streak = .16 + .014 * b
      const j = i * 6
      points[j] = x
      points[j + 1] = y
      points[j + 2] = z
      points[j + 3] = snowy ? x + .78 - sway : x - streak * gust * .89 / 3
      points[j + 4] = y + (snowy ? .5 + .35 * sway : streak)
      points[j + 5] = snowy ? z + .46 + sway : z - streak * gust * .46 / 3
      // What has met a roof on its way goes on below the ground.
      if (over.length && (sheltered(x, y, z, over) || sheltered(points[j + 3]!, points[j + 4]!, points[j + 5]!, over)))
        points[j + 1] = points[j + 4] = -1000
    }
    rainGeo.attributes.position!.needsUpdate = true
    if (rings.visible) {
      rings.count = Math.floor(110 * rain)
      for (let i = 0; i < rings.count; i++) {
        const [a, b, c] = seeds[i]!,
          age = wrap(t * 3 + b, 1)
        if (rings.userData[i] !== Math.floor(t * 3 + b)) {
          const x = p.x + (a - 10) * 0.57,
            z = p.z + (c - 10) * 0.57
          let y = Math.max(0, (away?.ground ?? regionHeight)(x, z))
          if (!away && Math.abs(x) < 1.32 && z < 4.15 && z > -6) y = 0.9
          if (!away && z > 0 && z < 354 && Math.abs(x - creek(z)) < 1.7)
            y = Math.max(y, z < 150 ? creekLevel(z) : river(z))
          if (sheltered(x, y + 0.2, z, over)) y = -1000
          rings.userData[i] = Math.floor(t * 3 + b)
          rings.userData['p' + i] = new T.Vector3(x, y + 0.024, z)
        }
        dummy.position.copy(rings.userData['p' + i])
        dummy.scale.setScalar(0.018 + 0.096 * age)
        dummy.updateMatrix()
        rings.setMatrixAt(i, dummy.matrix)
      }
      rings.instanceMatrix.needsUpdate = true
    }
  }
}

/** The lights of three.js, where `gleam` is the share of the sun's highlight
 * that is left. Fires and lamps, which come first, keep all of theirs. */
function dullSun(gleam: string) {
  const sunlight = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'
  const lights = T.ShaderChunk.lights_fragment_begin
  if (!lights.includes(sunlight)) throw new Error('The sun shader does not fit this three.js')
  return lights.replace(
    sunlight,
    `float gleam = ${gleam};
 material.specularColor *= gleam;
 material.specularF90 *= gleam;
 ${sunlight}`,
  )
}

// Reuse one program for instanced stones and soil. World coordinates avoid
// a visible reset of cloud shadows and puddles at streamed tile boundaries.
interface SurfaceExposure {
  terrain?: Soil
  /** What another land adds to its ground (soilShader). */
  own?: string
  patina?: boolean
  /** Broken stone (crag-map.ts); it needs no other texture. */
  rock?: boolean
  absorption?: number
  damp?: number
  wetRoughness?: number
  poolLight?: number
}
export function exposed(
  material: T.MeshStandardMaterial,
  {
    terrain,
    own,
    patina = false,
    rock = false,
    absorption = 1,
    damp = 0,
    wetRoughness = 0.085,
    poolLight = 1,
  }: SurfaceExposure = {},
) {
  const craggy = rock || (terrain && terrain !== 'plain')
  material.onBeforeCompile = (s) => {
    s.uniforms.cover = cover
    s.uniforms.rainfall = rainfall
    s.uniforms.sunlight = day
    s.uniforms.wet = wetness
    s.uniforms.clouds = skyCover
    s.uniforms.blow = windTime
    if (craggy) s.uniforms.crags = { value: cragMap() }
    s.uniforms.surfaceExposure = {
      value: new T.Vector4(absorption, damp, wetRoughness, poolLight),
    }
    s.vertexShader =
      (terrain ? 'attribute vec3 cartLane; varying vec3 laneOffset;\n' : '') + 'varying vec3 place;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
 ${terrain ? 'laneOffset=cartLane;' : ''}
 vec4 surfacePoint=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 surfacePoint=instanceMatrix*surfacePoint;
 #endif
 place=(modelMatrix*surfacePoint).xyz;
 #include <project_vertex>`,
      )
    s.fragmentShader =
      (terrain ? 'varying vec3 laneOffset;\n' : '') +
      (craggy ? 'uniform sampler2D crags;\n' : '') +
      `varying vec3 place;uniform vec3 cover;uniform float wet,clouds,blow,sunlight,rainfall;uniform vec4 surfaceExposure;
 float cloudHash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);}
 float cloudNoise(vec2 p){
 vec2 a=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(cloudHash(a),cloudHash(a+vec2(1,0)),f.x),mix(cloudHash(a+vec2(0,1)),cloudHash(a+1.),f.x),f.y);}
 ${terrain === 'stream' ? cobbleShader : ''}
 ${underSkyShader}` +
      s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
 #include <roughnessmap_fragment>
 // Neither weather nor lichen comes in under a roof (roofs.ts).
 float open=${patina ? '' : 'wet+cover.z<.004?1.:'}underSky(place);
 float soaked=wet*open, white=cover.z*open;
 vec2 field=place.xz*.028+vec2(blow*.014,0.);
 float shade=smoothstep(.31,.68,.67*cloudNoise(field)+.33*cloudNoise(field*2.7));
 ${terrain ? soilShader(terrain, own) : `
 ${rock ? boulderShader : ''}
 float pools=smoothstep(.6,1.6,sin(place.x*2.+sin(place.z*3.))+cos(place.z*2.4+place.x))*(1.-smoothstep(.03,.18,abs(dFdx(place.y))+abs(dFdy(place.y))));
 float moisture=max(soaked, surfaceExposure.y);
 float film=clamp(moisture*surfaceExposure.x*(.62+.38*pools),0.,1.);
 roughnessFactor=mix(roughnessFactor,surfaceExposure.z,film);
 diffuseColor.rgb*=1.-.36*film-(.08+.23*clouds)*shade;
 ${patina ? `
 vec2 timber = vec2(place.x+place.z*.81,place.y);
 float bleaching = cloudNoise(timber*vec2(1.6,4.));
 float streaks = cloudNoise(timber*vec2(15.,.85));
 float lichen = smoothstep(.6,.84,.58*bleaching+.26*streaks+.16*cloudNoise(place.xz*16.));
 diffuseColor.rgb *= .78 + .35*streaks;
 diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.21,.166,.119),.27*bleaching);
 diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.071,.095,.035),lichen*open*(.55+.21*soaked));` : ''}
 diffuseColor.rgb+=vec3(.06,.095,.14)*soaked*pools*surfaceExposure.w;
 // Snow settles on whatever faces the sky: roofs, rocks, rails and logs.
 if(white>.001){
   float skyward = (vec4(normalize(vNormal),0.)*viewMatrix).y;
   // The underside of cloth stays bare.
   #ifdef DOUBLE_SIDED
   if(!gl_FrontFacing) skyward = -skyward;
   #endif
   float drift = cloudNoise(place.xz*2.3+place.y);
   float settled = white*smoothstep(.42,.74,skyward+.34*(drift-.5));
   diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.75,.82,.88)*(.8+.2*drift),settled*.94);
   roughnessFactor = mix(roughnessFactor,.93,settled);
 }
 `}
 `,
      )
    if (terrain)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <lights_physical_fragment>',
          // Grains of soil shade one another. Without this a road toward a low
          // sun turns as white as ice; only the pools may gleam like that.
          `#include <lights_physical_fragment>
 material.specularColor *= mix(.3+.2*moisture,1.,pools);
 material.specularF90 = mix(.03+.09*moisture,1.,pools);`,
        )
        .replace(
          '#include <opaque_fragment>',
          poolShader + '\n#include <opaque_fragment>',
        )
    // Crumbs and pits swallow the gleam of dry earth and stone. Only what is
    // wet, or covered with snow, shines when the sun stands behind it.
    if (terrain || rock)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        dullSun(terrain ? 'max(max(.12,.8*moisture),max(pools,.5*frost))' : 'max(.22,film)'),
      )
    if (craggy)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
 // The blocks of a rock face, each turned its own way.
 vec3 lean=(viewMatrix*vec4(rockSlope,0.)).xyz;
 normal=normalize(normal-lean+normal*dot(lean,normal));
 ${terrain ? `// The cobbles of the stream bed stand up from their gaps.
 if(stoneRise>0.){
   vec3 along=dFdx(-vViewPosition), down=dFdy(-vViewPosition);
   vec3 r1=cross(down,normal), r2=cross(normal,along);
   float area=dot(along,r1)*faceDirection;
   normal=normalize(abs(area)*normal-sign(area)*(dFdx(stoneRise)*r1+dFdy(stoneRise)*r2));
 }` : ''}`,
        )
  }
  material.customProgramCacheKey = () => 'exposed:' + patina + ':' + rock + ':' + terrain + ':' + material.onBeforeCompile.toString()
}
