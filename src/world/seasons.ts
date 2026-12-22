import { Vector3 } from 'three'
import type { Season } from '../simulation/calendar.ts'
import { bankReach, cragFrom, type Soil } from './soil.ts'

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

// Two sizes of rounded cobbles; returns their tone, and their height above
// the gaps in the second component. Used on the bed and banks of the stream.
export const cobbleShader = `
 vec2 cobbles(vec2 p){
   vec2 cell = floor(p);
   float first = 9., second = 9., tone = 0.;
   for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
     vec2 q = cell+vec2(i,j);
     vec2 spot = q+.5+.38*(2.*vec2(cloudHash(q),cloudHash(q+7.7))-1.);
     float d = length(p-spot);
     if(d<first){ second = first; first = d; tone = cloudHash(q+3.1); }
     else second = min(second,d);
   }
   return vec2(tone,smoothstep(.02,.42,second-first));
 }
`

const cragShader = `
 // Steep ground is bare rock: tilted beds, cracks, lichen, and turf that
 // hangs on where a ledge gives it room.
 float crag = 1.-smoothstep(.66,${cragFrom},up);
 if(crag>.01){
   // Seen from the side the triangle faces most, so nothing smears.
   vec2 wall = vec2(abs(facet.x)>abs(facet.z) ? place.z : place.x,place.y);
   float span = length(fwidth(place));
   float broad = cloudNoise(wall*vec2(.07,.11)+7.), beds = place.y*.62+place.x*.10+3.2*broad;
   float band = cloudNoise(vec2(beds,wall.x*.05)), crack = cloudNoise(wall*vec2(.62,.17)+vec2(2.*band));
   float grit = cloudNoise(wall*vec2(1.9,2.6));
   vec3 stone = mix(vec3(.072,.070,.066),vec3(.205,.190,.168),.6*band+.4*grit);
   stone *= (.62+.55*smoothstep(.16,.46,crack))*(.8+.45*broad);
   stone = mix(stone,vec3(.155,.160,.095),.45*smoothstep(.62,.84,grit*.5+broad*.6));
   float ledge = smoothstep(.50,.66,cloudNoise(wall*vec2(.11,.42)+3.)+.55*(up-.55))*smoothstep(.36,.6,up);
   stone = mix(stone,vec3(.060,.082,.030)*(.7+.7*grit),ledge);
   // Close up, the grain of the rock; it stands out with the cracks.
   float near = 1.-smoothstep(.03,.16,span);
   float grain = near>0. ? .62*cloudNoise(wall*vec2(7.3,9.7))+.38*cloudNoise(wall*vec2(31.,37.)+4.) : .5;
   stone *= 1.+.62*near*(grain-.5);
   soil = mix(soil,stone,crag);
   stoneRise = crag*(1.-.7*ledge)*(.17*smoothstep(.12,.5,crack)+.07*grit+.03*near*grain)*(1.-smoothstep(.25,.9,span));
 }
`
const streamShader = `
 // The stream runs over washed stones; the banks grade into the soil.
 float bank = place.z>.5 && place.z<360. ?
   abs(place.x-7.-1.55*sin(place.z*.19)-.03*place.z) : 9.;
 if(bank<${bankReach}){
   vec2 big = cobbles(place.xz*vec2(5.6,4.7)), small = cobbles(place.xz*vec2(13.,11.5)+4.);
   float large = step(.45,fract(big.x*7.3))*smoothstep(.1,.5,big.y);
   vec2 stone = mix(small,big,large);
   // Past a few pixels a stone, only their average is left.
   float coarse = smoothstep(.25,1.1,length(fwidth(place.xz))*13.);
   stone = mix(stone,vec2(.55,.62),coarse);
   vec3 pebble = mix(vec3(.105,.098,.088),vec3(.29,.265,.225),stone.x*stone.x);
   pebble = mix(pebble,vec3(.21,.135,.085),step(.84,fract(stone.x*5.7))*.7);
   pebble *= .30+.80*stone.y;
   float washed = (1.-smoothstep(1.55,2.75,bank+1.3*(hollows-.5)))*smoothstep(.72,.93,up);
   frost *= smoothstep(1.35,1.9,bank+.7*(hollows-.5));
   float damp = 1.-smoothstep(1.35,2.05,bank+.5*(hollows-.5));
   soil = mix(soil,pebble*(1.-.38*damp),washed);
   stoneRise = washed*(1.-frost)*stone.y*.022;
   moisture = max(moisture,damp*.55);
   pools = 0.;
 }
`

// The ground and route share world coordinates. Derivatives of height alone
// depend on camera distance, so use the actual facet slope to place pools.
export const soilShader = (kind: Soil) => `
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
 float moisture = max(wet,shore), stoneRise = 0.;
 vec3 soil = diffuseColor.rgb;
 soil = mix(soil,vec3(.105,.054,.028)*(.82+.41*hollows),rut*(.42+.51*wet));
 soil *= 1.+.23*ridge-.33*rut;
 ${kind === 'plain' ? '' : cragShader}
 soil *= mix(vec3(1.),vec3(.91,1.14,.83),cover.x);
 soil = mix(soil,soil*vec3(1.17,.89,.62),cover.y);
 soil *= 1.-.34*moisture-.14*pools-(.08+.23*clouds)*shade;
 ${kind === 'stream' ? streamShader : ''}
 diffuseColor.rgb = mix(soil, vec3(.75,.82,.88)*(.71+.29*hollows),frost);
 // Wet soil is dark more than shiny; only the hollows glisten.
 roughnessFactor = mix(mix(roughnessFactor,mix(.74,.52,smoothstep(.45,.75,hollows)),moisture),.085,pools);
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
