import { Vector3 } from 'three'
import type { Season } from '../simulation/calendar.ts'

// Summer, autumn and snow coverage. Spring is the unmodified palette.
// Shared uniforms also reach tiles streamed in during a transition.
export const cover = { value: new Vector3() }
export const rainfall = { value: 0 }
const target = new Vector3()

export function advanceCover(season: Season, snow: number, rain: number, dt: number) {
  target.set(
    Number(season === 'summer'),
    Number(season === 'autumn'),
    season === 'winter' ? 1 : Math.min(1, snow * 1.08),
  )
  cover.value.lerp(target, 1 - Math.exp(-dt * 2.6))
  rainfall.value = rain
}

// The ground and route share world coordinates. Derivatives of height alone
// depend on camera distance, so use the actual facet slope to place pools.
export const soilShader = `
 vec3 facet = cross(dFdx(place),dFdy(place));
 float up = abs(facet.y)/max(length(facet),1.e-10);
 float hollows = .71*cloudNoise(place.xz*.87)+.29*cloudNoise(place.xz*3.9);
 float frost = cover.z * smoothstep(.57,.91,up) * smoothstep(.03,.56,place.y);
 float shore = 1.-smoothstep(.05,.39,place.y);
 float pools = smoothstep(.75,.998,up) * smoothstep(.605,.76,hollows+.092*wet)
             * smoothstep(.09,.62,wet)*(1.-frost);
 pools *= smoothstep(.95,.999,up);
 float offset = length(laneOffset.xy) + .105*(hollows-.5);
 float wheel = abs(offset-.59);
 float rut = (1.-smoothstep(.036,.134,wheel))*smoothstep(.48,.98,laneOffset.z);
 float ridge = (1.-smoothstep(.015,.059,abs(wheel-.145)))*laneOffset.z;
 float trough = rut * smoothstep(.31,.63,hollows) * smoothstep(.975,.999,up);
 pools = max(pools*.72,trough*smoothstep(.18,.68,wet)*(1.-frost));
 float moisture = max(wet,shore);
 vec3 soil = diffuseColor.rgb;
 soil = mix(soil,vec3(.105,.054,.028)*(.82+.41*hollows),rut*(.42+.51*wet));
 soil *= 1.+.23*ridge-.33*rut;
 soil *= mix(vec3(1.),vec3(.91,1.14,.83),cover.x);
 soil = mix(soil,soil*vec3(1.45,.86,.63),cover.y);
 soil *= 1.-.34*moisture-.14*pools-(.08+.23*clouds)*shade;
 diffuseColor.rgb = mix(soil, vec3(.75,.82,.88)*(.71+.29*hollows),frost);
 roughnessFactor = mix(mix(roughnessFactor,.46,moisture),.085,pools);
 roughnessFactor = mix(roughnessFactor,.91,frost);
`

// Sky tint and capillary rings, without another mirror pass.
export const poolShader = `
 if(pools>.015){
   vec2 cell = place.xz*2.6;
   float seed = cloudHash(floor(cell));
   float age = fract(blow*(1.33+seed*.7)+seed*7.);
   float radius = length(fract(cell)-.5+.21*vec2(seed-.5,fract(9.*seed)-.5));
   float ring = (1.-smoothstep(.01,.055,abs(radius-age*.46)))*(1.-age)*rainfall;
   float grazing = 1.-abs(normalize(cameraPosition-place).y);
   vec3 sky = mix(vec3(.105,.18,.24),vec3(.42,.51,.6),grazing)*(.045+.955*sunlight);
   outgoingLight = mix(outgoingLight,sky,pools*(.17+.34*grazing+.22*ring));
 }
`
