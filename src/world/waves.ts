// Shared displacement for the fjord surface and the shoreline foam.
export const swellShader = `
uniform float swellTime;
uniform float windStrength;
float swell(vec2 point) {
  float strength = clamp(windStrength, .6, 2.9);
  float primary = sin(dot(point,vec2(.44,.96)) - swellTime*2.35);
  float cross = sin(dot(point,vec2(-.83,1.39)) - swellTime*2.92);
  return strength * (.045*primary + .024*cross + .009*sin(dot(point,vec2(.95,2.18))-swellTime*4.7));
}
`

export function swellAt(x: number, z: number, time: number, wind: number) {
  const primary = Math.sin(x * 0.44 + z * 0.96 - time * 2.35)
  const cross = Math.sin(-x * 0.83 + z * 1.39 - time * 2.92)
  return Math.min(2.9, Math.max(0.6, wind)) * (0.045 * primary + 0.024 * cross + .009*Math.sin(.95*x+2.18*z-time*4.7))
}
