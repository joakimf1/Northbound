import { Vector3 } from 'three'
import type { Season } from '../simulation/calendar.ts'
import { cragSteep, cragTile } from './crag-map.ts'
import { bankReach, bareTops, type Soil } from './soil.ts'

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
 // Steep ground is bare rock (crag-map.ts), seen from two sides at once so
 // that nothing smears and no triangle shows. Turf ends in a ragged edge.
 float brow = .75+.14*(hollows-.5)+${bareTops.more}*smoothstep(${bareTops.from}.,${bareTops.to}.,place.y);
 float crag = 1.-smoothstep(brow-.05,brow+.04,up);
 if(crag>.01){
   vec2 side = pow(abs(skyward.xz),vec2(4.));
   side /= side.x+side.y+1.e-5;
   // The beds dip a little toward the fjord.
   vec2 east = vec2(place.z,place.y+.13*place.z)/${cragTile}., south = vec2(place.x+2.9,place.y+.09*place.x+3.3)/${cragTile}.;
   vec4 a = texture2D(crags,east), b = texture2D(crags,south);
   vec4 rock = a*side.x+b*side.y;
   // Near by, each face has its chips. Far off those are too small to see, and
   // the faces, one tile after the other, would lie like scales. There the
   // same breaks ten times as large shape the whole wall.
   float away = length(vViewPosition), far = smoothstep(32.,115.,away);
   float close = away<32. ? 1.-smoothstep(13.,32.,away) : 0.;
   float size = away<32. ? 4.7 : .134;
   vec4 c = texture2D(crags,east*size+.31), d = texture2D(crags,south*size+.17);
   vec4 chips = mix(vec4(.584,.5,.5,.118),c*side.x+d*side.y,away<32. ? close : far);
   rock = mix(rock,vec4(.584,.5,.5,.118),.8*far);
   float broad = cloudNoise(vec2(place.x+place.z,place.y*1.7)*.11+7.);
   float tone = rock.r*(.62-.6*far+(.76+1.03*far)*chips.r);
   vec3 stone = mix(vec3(.034,.032,.031),vec3(.262,.246,.222),tone*(.62+.76*broad));
   stone = mix(stone,stone*vec3(1.28,.98,.74),.55*smoothstep(.5,.8,broad+.5*(chips.g-.5)));
   // Pale lichen on the worn faces, moss and grit where a block makes a shelf.
   float crust = smoothstep(.70,.86,.55*chips.r+.45*rock.r+.5*(hollows-.5));
   stone = mix(stone,vec3(.235,.245,.180),.5*crust);
   float ledge = clamp((rock.a+far*chips.a)*1.5*smoothstep(.32,.62,broad+.35*(up-.4)),0.,1.);
   stone = mix(stone,vec3(.050,.068,.024)*(.6+.9*chips.r),ledge);
   soil = mix(soil,stone,crag);
   float base = 1.-.8*far, rest = .4*close+1.5*far;
   vec2 r = base*(a.gb-.5)+rest*(c.gb-.5), s = base*(b.gb-.5)+rest*(d.gb-.5);
   rockSlope = ${(2 * cragSteep).toFixed(2)}*crag*(1.-.6*ledge)*vec3(s.x*side.y,r.y*side.x+s.y*side.y,r.x*side.x);
 }
`
/** Loose stone: the same broken faces, seen from three sides and finer. */
export const boulderShader = `
 vec3 outward = inverseTransformDirection(normalize(vNormal),viewMatrix);
 vec3 side = pow(abs(outward),vec3(5.));
 side /= side.x+side.y+side.z;
 vec4 a = texture2D(crags,place.zy*.36), b = texture2D(crags,place.xy*.36+.37), c = texture2D(crags,place.xz*.36+.61);
 vec4 broken = a*side.x+b*side.z+c*side.y;
 diffuseColor.rgb *= .34+1.13*broken.r;
 vec2 r = a.gb-.5, s = b.gb-.5, t = c.gb-.5;
 // Whoever passes a stone sees it from an arm's length: its chips have chips.
 float close = 1.-smoothstep(4.,13.,length(vViewPosition));
 if(close>0.){
   a = texture2D(crags,place.zy*1.7+.19); b = texture2D(crags,place.xy*1.7+.53); c = texture2D(crags,place.xz*1.7+.83);
   diffuseColor.rgb *= mix(1.,.2+1.37*(a.r*side.x+b.r*side.z+c.r*side.y),close);
   r += .8*close*(a.gb-.5); s += .8*close*(b.gb-.5); t += .8*close*(c.gb-.5);
 }
 vec3 rockSlope = ${(1.5 * cragSteep).toFixed(2)}*vec3(s.x*side.z+t.x*side.y,r.y*side.x+s.y*side.z,r.x*side.x+t.y*side.y);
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

// The ground and route share world coordinates. `own` is what another land
// adds of its own: it may change `soil` and `rockSlope` before the weather.
export const soilShader = (kind: Soil, own = '') => `
 // The slope of the ground itself: the triangles it is made of never show.
 vec3 skyward = inverseTransformDirection(normalize(vNormal),viewMatrix);
 float up = abs(skyward.y);
 float hollows = .71*cloudNoise(place.xz*.87)+.29*cloudNoise(place.xz*3.9);
 float frost = white * smoothstep(.57,.91,up) * smoothstep(.03,.56,place.y);
 float shore = 1.-smoothstep(.05,.39,place.y);
 float pools = smoothstep(.75,.998,up) * smoothstep(.605,.76,hollows+.092*soaked)
             * smoothstep(.09,.62,soaked)*(1.-frost);
 pools *= smoothstep(.95,.999,up);
 float offset = length(laneOffset.xy) + .105*(hollows-.5);
 float wheel = abs(offset-.59);
 float rut = (1.-smoothstep(.036,.134,wheel))*smoothstep(.48,.98,laneOffset.z);
 float ridge = (1.-smoothstep(.015,.059,abs(wheel-.145)))*laneOffset.z;
 float trough = rut * smoothstep(.31,.63,hollows) * smoothstep(.975,.999,up);
 pools = max(pools*.72,trough*smoothstep(.18,.68,soaked)*(1.-frost));
 float moisture = max(soaked,shore), stoneRise = 0.;
 vec3 rockSlope = vec3(0.);
 vec3 soil = diffuseColor.rgb;
 soil = mix(soil,vec3(.105,.054,.028)*(.82+.41*hollows),rut*(.42+.51*soaked));
 soil *= 1.+.23*ridge-.33*rut;
 ${kind === 'plain' ? '' : cragShader}
 ${own}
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
