// Short, sharper crests travel in groups. Use identical phases for the water,
// foam, boat hulls and surfacing wildlife. The second harmonic has zero mean.
export const swellShader = `
uniform float swellTime;
uniform float windStrength;
float swell(vec2 point) {
  float strength = clamp(windStrength, .6, 2.9);
  float primary = sin(dot(point,vec2(.44,.96)) - swellTime*2.35);
  float crossing = sin(dot(point,vec2(-.83,1.39)) - swellTime*2.92);
  float groupGain = .9 + .19*sin(dot(point,vec2(.083,.154)) - swellTime*.24);
  float crestLift = (primary*primary-.5)*strength*.006;
  return strength * (groupGain*(.045*primary + crestLift) + .024*crossing
    + .009*sin(dot(point,vec2(.95,2.18))-swellTime*4.7));
}
// The same height in x with its slope along x and z.
vec3 swellSlope(vec2 point) {
  float strength = clamp(windStrength, .6, 2.9);
  float a = dot(point,vec2(.44,.96)) - swellTime*2.35, b = dot(point,vec2(-.83,1.39)) - swellTime*2.92;
  float c = dot(point,vec2(.95,2.18)) - swellTime*4.7;
  float primary = sin(a), groupGain = .9 + .19*sin(dot(point,vec2(.083,.154)) - swellTime*.24);
  return strength * (
    vec3(groupGain*(.045*primary + (primary*primary-.5)*strength*.006),
      vec2(.44,.96)*(groupGain*cos(a)*(.045+.012*primary*strength)))
    + vec3(.024*sin(b), vec2(-.83,1.39)*.024*cos(b))
    + vec3(.009*sin(c), vec2(.95,2.18)*.009*cos(c)));
}
`

export function swellAt(x: number, z: number, time: number, wind: number) {
  const strength = Math.min(2.9, Math.max(0.6, wind))
  const primary = Math.sin(x * 0.44 + z * 0.96 - time * 2.35)
  const crossing = Math.sin(-x * 0.83 + z * 1.39 - time * 2.92)
  const groupGain = .9 + .19*Math.sin(.083*x + .154*z - time*.24)
  const crestLift = (primary*primary-.5)*strength*.006
  return strength * (groupGain*(.045*primary + crestLift) + .024*crossing
    + .009*Math.sin(.95*x+2.18*z-time*4.7))
}
