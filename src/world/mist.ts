import * as T from 'three'
import { regionHeight } from './region.ts'
import { random } from './cove.ts'

export function morningMist(fraction: number, elevation: number) {
  return (
    Math.max(0, Math.sin(fraction * Math.PI * 2)) *
    T.MathUtils.smoothstep(elevation, -6, 2) *
    (1 - T.MathUtils.smoothstep(elevation, 7, 22))
  )
}

// All banks share a colour, so overlapping alpha needs no per-bank sorting.
// Recycle a 7x7 grid beyond the fade radius, sampling heights only on entry.
export function mistBanks(
  scene: T.Scene,
  tint: T.Color,
  wind: T.IUniform<number>,
) {
  const strength = { value: 0 }
  const banks = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { strength, tint: { value: tint }, wind },
      vertexShader: `
 uniform float wind;
 varying vec2 q;
 varying float amount, bankPhase;
 void main(){
 vec3 center=instanceMatrix[3].xyz;
 float phase=center.z*.7+center.x;
 bankPhase = phase+wind*.24;
 float d=length(center.xz-cameraPosition.xz);
 amount=smoothstep(9.,23.,d)*(1.-smoothstep(46.,67.,d))*instanceMatrix[2].z;
 center.x+=sin(wind*.12+phase)*2.;
 vec4 eye=viewMatrix*vec4(center,1.);
 eye.xy+=position.xy*vec2(instanceMatrix[0].x,instanceMatrix[1].y);
 q=uv*2.-1.;

 gl_Position=projectionMatrix*eye;
 }`,
      fragmentShader: `
 varying vec2 q;
 varying float amount, bankPhase;
 uniform vec3 tint;
 uniform float strength;
 void main(){
 // Sample in the fragment, not only at the four billboard corners.
 vec2 p = q;
 p.y += (1.-q.y*q.y)*(.16*sin(6.*q.x+bankPhase)+.09*sin(15.*q.x-bankPhase));
 float a = max(0.,1.-dot(p,p));
 float wisps = .82+.12*sin(27.*p.x+4.*p.y+bankPhase)+.06*sin(53.*p.x-7.*p.y-bankPhase);
 gl_FragColor=vec4(tint*(1.+.09*p.y),strength*amount*a*a*wisps);
 #include <colorspace_fragment>
 }`,
    }),
    49,
  )
  banks.layers.set(1)
  banks.frustumCulled = false
  scene.add(banks)
  let lastX = Infinity,
    lastZ = Infinity
  const matrix = new T.Matrix4()
  return (x: number, z: number, density: number) => {
    banks.visible = density > 0.005
    if (!banks.visible) return
    strength.value = density
    const cx = Math.round(x / 24),
      cz = Math.round(z / 24)
    if (cx === lastX && cz === lastZ) return
    lastX = cx
    lastZ = cz
    let i = 0
    for (let a = cx - 3; a <= cx + 3; a++)
      for (let b = cz - 3; b <= cz + 3; b++) {
        const rng = random(41379 + a * 391 + b * 17231)
        const u = a * 24 + rng() * 12 - 6,
          v = b * 24 + rng() * 12 - 6
        const h = Math.max(0, regionHeight(u, v))
        const basin = (regionHeight(u-8,v)+regionHeight(u+8,v)+regionHeight(u,v+8)+regionHeight(u,v-8))*.25-h
        const weight = (1 - .68 * T.MathUtils.smoothstep(h,1,44)) * (.82+.38*T.MathUtils.smoothstep(basin,-.65,.9))
        matrix
          .makeScale(38 + rng() * 25, 2.6 + rng() * 3, weight)
          .setPosition(u, h + 0.45 + rng(), v)
        banks.setMatrixAt(i++, matrix)
      }
    banks.instanceMatrix.needsUpdate = true
  }
}
