import * as T from 'three'

// One air for everything: the sky's horizon, the fjord, the mountains, the
// far hills and the trees all fade into the same haze, thicker near the
// ground and warm toward a low sun. Three.js's own fog has one flat colour
// and no height, so near trees turned into pale cut-outs in front of dark
// peaks that had no fog at all.
//
// The values are typed arrays on purpose: UniformsUtils.clone copies vectors
// and colours but keeps these by reference, so every built-in material shares
// them without a per-material hook.
const share = (...values: number[]) => ({ value: new Float32Array(values) })

export const air = {
  /** Haze colour at the horizon, linear. */
  airHaze: share(0.35, 0.45, 0.57),
  /** Direction to the sun or moon. */
  airSun: share(0, 1, 0),
  /** Light scattered forward around it, linear. */
  airGlow: share(0, 0, 0),
  /** 1 / scale height (m⁻¹), and density (m⁻¹) at sea level. */
  airShape: share(1 / 95, 0.0022),
  /** Low mist (mist.ts): the height it lies on, 1 / its scale height (m⁻¹),
   * density (m⁻¹, 0 for none) and how far it has drifted. */
  airBank: share(0, 0.25, 0, 0),
}

/** How much of the view the air hides over an offset from the camera, low mist aside. */
export function airAmount(
  offset: { x: number; y: number; z: number },
  eyeY: number,
  shape: ArrayLike<number> = air.airShape.value,
) {
  const fall = shape[0]!,
    density = shape[1]!
  const climb = Math.max(-4, offset.y * fall)
  const column =
    Math.exp(-Math.max(0, eyeY) * fall) *
    (Math.abs(climb) < 0.001 ? 1 : (1 - Math.exp(-climb)) / climb)
  return 1 - Math.exp(-density * Math.hypot(offset.x, offset.y, offset.z) * column)
}

export const airShader = `
  uniform vec3 airHaze, airSun, airGlow;
  uniform vec2 airShape;
  uniform vec4 airBank;
  vec3 airTint(vec3 ray){
    // d to the 2nd, 6th and 28th: every pixel pays for this, so no pow().
    float d = max(0., dot(ray, airSun)), d2 = d*d, d4 = d2*d2, d8 = d4*d4;
    return airHaze + airGlow * (.16*d2 + .34*d2*d4 + .5*d4*d8*d8*d8);
  }
  // Three looks along the way through the mist near the viewer. It has no
  // surface of its own, so nothing that stands in it is cut by an edge.
  float airMist(vec3 offset, float far){
    float reach = min(far, 80.), sum = 0.;
    for(int i=0;i<3;i++){
      vec3 p = cameraPosition + offset*(reach/far*(.22+.36*float(i)));
      float drift = airBank.w;
      sum += exp(-max(0., p.y-airBank.x)*airBank.y) * (.52
        + .48*sin(p.x*.071+1.3*sin(p.z*.053+drift)+.7*drift)*sin(p.z*.089-1.1*sin(p.x*.047-.8*drift)));
    }
    return airBank.z*reach*sum*.333;
  }
  float airAmount(vec3 offset){
    float far = length(offset);
    float climb = max(-4., offset.y*airShape.x);
    float column = exp(-max(0., cameraPosition.y)*airShape.x)
      * (abs(climb) < .001 ? 1. : (1.-exp(-climb))/climb);
    float depth = airShape.y*far*column;
    if(airBank.z > 0. && far > .01) depth += airMist(offset, far);
    return 1.-exp(-depth);
  }`

T.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vAirOffset;
#endif`
T.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vAirOffset = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;
#endif`
T.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  varying vec3 vAirOffset;
  ${airShader}
#endif`
// Fog comes after the colour conversion, so the haze is converted too.
T.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb,
    linearToOutputTexel(vec4(airTint(normalize(vAirOffset)), 1.)).rgb,
    airAmount(vAirOffset));
#endif`
Object.assign(T.UniformsLib.fog, air)
for (const lib of Object.values(T.ShaderLib))
  if ('fogColor' in lib.uniforms) Object.assign(lib.uniforms, air)

const day = new T.Color(0x94b2d2),
  overcast = new T.Color(0x84909b),
  bank = new T.Color(0x9ca7ae),
  night = new T.Color(0x132237),
  ember = new T.Color(0xff8a4c),
  gold = new T.Color(0xffd9a6),
  rose = new T.Color(0xc98d8e),
  haze = new T.Color(),
  glow = new T.Color()

export interface Sky {
  /** 0 night … 1 day. */
  daylight: number
  /** 0 high sun … 1 sun at the horizon. */
  warmth: number
  /** Direct sunlight, 0–1. */
  direct: number
  /** Strength of the moon's light, 0–1. */
  moonlight: number
  cloud: number
  mist: number
  /** Morning mist, 0–1. */
  dawn: number
}

/** Sets the air for the time of day and weather; returns the haze colour. */
export function setAir(sky: Sky, light: T.Vector3) {
  const { daylight, warmth, cloud, mist } = sky
  // Strongest with the sun on the horizon, gone once the night has come.
  const twilight = 4 * daylight * (1 - daylight) * (1 - cloud) * (1 - 0.7 * mist)
  haze
    .copy(day)
    .lerp(ember, 0.13 * warmth * (1 - cloud))
    .lerp(overcast, 0.85 * cloud)
    .lerp(bank, 0.8 * mist)
    .lerp(rose, 0.42 * twilight)
    .multiplyScalar(1 - 0.24 * warmth)
    .lerp(night, 1 - daylight)
  haze.toArray(air.airHaze.value)
  const open = 1 - 0.85 * cloud
  if (sky.direct > 0)
    glow
      .copy(gold)
      .lerp(ember, warmth)
      .multiplyScalar(open * Math.max(sky.direct * (0.16 + 0.62 * warmth), 0.62 * twilight ** 0.5 * (1 - sky.direct)))
  else if (daylight > 0.01) glow.copy(ember).multiplyScalar(0.62 * open * twilight ** 0.5)
  else glow.setRGB(0.03, 0.045, 0.075).multiplyScalar(sky.moonlight * open)
  glow.toArray(air.airGlow.value)
  light.toArray(air.airSun.value)
  // Mist stands higher than the everyday haze, which thins above the hills.
  air.airShape.value[0] = 1 / (95 + 190 * mist)
  air.airShape.value[1] = 0.0022 + 0.0019 * sky.dawn + 0.0011 * cloud + 0.036 * mist * mist + 0.004 * mist
  return haze
}
