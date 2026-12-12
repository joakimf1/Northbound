import * as T from 'three'
import { SECONDS_PER_DAY, sunAt } from '../simulation/calendar.ts'
import { celestialDirection } from './daylight.ts'

// Approximate the lunar orbit against the same rotated sky as the sun.
// The first evening starts near full moon. The orbit is independent of weather.
export function moonAt(seconds: number) {
  const phase = (seconds / (29.53 * SECONDS_PER_DAY) + 0.095) % 1
  const direction = celestialDirection(
    sunAt(seconds - phase * SECONDS_PER_DAY).direction,
  ).negate()
  const lit = (1 + Math.cos(phase * Math.PI * 2)) / 2
  return { direction, lit }
}
export const moon = { value: new T.Vector3() },
  rotation = { value: 0 },
  aurora = { value: 0 }
export const nightShader = `
uniform vec3 moon;
uniform float rotation,aurora;
float stars(vec2 p,float size){
 vec2 cell=floor(p),f=fract(p)-.5;
 float seed=hash(cell);
 f+=.57*vec2(hash(cell+17.)-.5,hash(cell+23.)-.5);
 float glow=1.-smoothstep(0.,size,length(f));
 return glow*step(.943,seed)*(.32+hash(cell+4.))*(.85+.15*sin(time*1.9+seed*1732.));
}
vec3 nightSky(vec3 v,float clouds){
 if(v.y<.002||day>.995)return vec3(0.);
 vec2 a=v.xz/(1.+v.y);
 float c=cos(rotation),s=sin(rotation);
 vec2 q=mat2(c,s,-s,c)*a;
 float st=stars(q*138.,.18)+stars(q*61.+19.,.104);
 float dust=noise2(q*21.)*.5+noise2(q*49.)*.33+noise2(q*130.)*.17;
 float band=exp(-15.*abs(dot(q,vec2(.81,-.58))+.19+.12*dust));
 vec3 col=vec3(.16,.20,.32)*st+vec3(.035,.048,.085)*band*dust*dust*3.;
 // Two drifting folds with a narrow lower edge and diffused upper light.
 for(int i=0;i<2;i++){
  float k=float(i),u=a.x*4.+a.y*2.+k*3.+time*.043;
  float arc=.245+.095*k+.065*sin(u*2.3)+.035*sin(4.1*u+.23*time)+.03*noise2(vec2(u*11.,time*.12));
  float h=v.y-arc;
  float r=smoothstep(-.022,.016,h)*exp(-max(0.,h)*12.);
  float rays=.35+.4*noise2(vec2(u*41.,time*.23))+.25*noise2(vec2(u*144.,time*.3));
  float strength=r*rays*(.6+.4*sin(u*2.+k+time*.12))*aurora;
  col+=mix(vec3(.018,.33,.17),vec3(.113,.04,.24),smoothstep(.015,.16,h))*strength;
 }
 vec3 offset=(v-moon)/.026;
 float radius=length(offset);
 col+=vec3(.023,.044,.11)*exp(-radius*.39)*max(0.,-dot(moon,sun));
 if(radius<1.04){
  vec3 normal=normalize(offset-moon*sqrt(max(0.,1.-radius*radius)));
  float lit=smoothstep(-.025,.025,dot(normal,sun));
  float maria=.73+.19*noise2(offset.xy*6.)+.08*noise2(offset.yz*33.);
  col=mix(col,vec3(.91,.94,1.)*(.009+lit*maria*1.65),1.-smoothstep(.94,1.04,radius));
 }
 return col*(1.-day)*smoothstep(.005,.15,v.y)*(1.-smoothstep(.49,.79,clouds+cover*.38));
}
`
