// Shared displacement for the fjord surface and the shoreline foam.
export const swellShader = `
uniform float swellTime;
uniform float windStrength;
float swell(vec2 point) {
  float strength = clamp(windStrength, .6, 2.9);
  float primary = sin(dot(point,vec2(.44,.96)) - swellTime*2.35);
  float cross = sin(dot(point,vec2(-.83,1.39)) - swellTime*2.92);
  return strength * (.045*primary + .024*cross);
}
`
