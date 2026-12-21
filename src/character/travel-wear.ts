import { MathUtils, Vector4, type Object3D } from 'three'

// x: saturation from rain, y: height of soaked hem, z: mud, w: exertion.
// Retain a waterline while the wool dries after wading.
export function exposure(
  state: Vector4,
  dt: number,
  rain: number,
  depth: number,
  mud: boolean,
  speed: number,
  fighting: boolean,
) {
  const soak = (level: number, goal: number, rate: number) =>
    MathUtils.lerp(level, goal, 1 - Math.exp(-dt * rate))
  state.x = soak(state.x, rain, rain > state.x ? 0.25 : 0.025)
  state.y = Math.max(state.y * Math.exp(-dt * 0.025), Math.min(1.15, depth))
  const soil = mud && speed > 0.25 && depth < 0.09
  state.z = soak(
    state.z,
    soil ? 1 : 0,
    soil ? speed * 0.035 : depth > 0.18 ? 0.95 : 0.001 + 0.04 * rain,
  )
  const stress = Math.max(MathUtils.smoothstep(speed, 1.6, 5), fighting ? 0.83 : 0)
  state.w = soak(state.w, stress, stress > state.w ? 4 : 0.46)
}

const worn = new WeakMap<Object3D, Vector4>()
export function travelWear(model: Object3D) {
  let state = worn.get(model)
  if (!state) {
    state = new Vector4(0, 0, 0, 0)
    worn.set(model, state)
  }
  return state
}

export const fabric = `
  // Stable thread direction in the untwisted garment. Filter it out in
  // distant shots instead of letting it shimmer as the character moves.
  float clothMask = smoothstep(.45,.56,h)*(1.-smoothstep(1.41,1.55,h));
  float textile = max(wool,shoulder);
  vec2 thread = vec2(bindPoint.x+front*.42,h)*1310.;
  float resolved = 1.-smoothstep(.6,3.1,length(fwidth(thread)));
  float weave = sin(thread.x+sin(thread.y)) * sin(thread.y*.81);
  float grainWear = sin(158.*h+13.*sin(bindPoint.x*73.))*sin(front*247.);
  float rubbed = (1.-textile)*grainWear*.09;
  diffuseColor.rgb *= 1.+clothMask*(rubbed+resolved*.16*weave*textile);
  float damp = max(travelState.x,1.-smoothstep(travelState.y-.01,travelState.y+.08,h));
  float wetCloth = damp*(1.-smoothstep(1.46,1.59,h));
  diffuseColor.rgb *= 1.-wetCloth*.36;
  float dirt = fract(sin(dot(floor(bindPoint*106.),vec3(16.53,22.19,9.13)))*18765.);
  float hem = 1.-smoothstep(.12,.62,h+.16*grainWear+.17*dirt);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.068,.034,.014)*(.65+.7*dirt),
    travelState.z*hem*(.36+.52*smoothstep(.2,.64,dirt)));
`
