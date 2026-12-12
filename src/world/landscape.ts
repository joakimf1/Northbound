import { house, shed } from './homestead-layout.ts'
import { laneDistance, dwellings } from './ravnhavn-layout.ts'
import { cleared } from './sites.ts'
import { vegetationWind } from './vegetation-wind.ts'
import { day } from './daylight.ts'
import { exposed } from './weather.ts'
import { river, spring } from './ecology.ts'
import { project, surface } from './grain.ts'
import * as T from 'three'
import {
  creek,
  hutDistance,
  n,
  pathDistance,
  random,
  smooth,
  type Land,
} from './cove.ts'

export function ground(land: Land) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(land.positions, 3))
  geometry.setIndex(new T.BufferAttribute(land.indices, 1))
  geometry.computeVertexNormals()
  const colors = [],
    rng = random(713)
  const p = geometry.attributes.position!,
    normal = geometry.attributes.normal!
  const grass = new T.Color(0x435e41),
    straw = new T.Color(0x99a154),
    soil = new T.Color(0x825838),
    stone = new T.Color(0x665755),
    track = new T.Color(),
    packed = new T.Color(0x735943),
    gravel = new T.Color(0x9c8d77),
    yard = new T.Color(0x686047),
    tidal = new T.Color(0x6e6a5b),
    skirting = new T.Color(0x463b2b)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    const c = grass.clone().lerp(straw, smooth(0.36 + n(x * 0.12, z * 0.14)))
    c.lerp(stone, smooth((0.95 - normal.getY(i)) * 4))
    c.lerp(soil, 1 - smooth((pathDistance(x, z) - 0.76 + rng() * 0.43) / 0.88))
    if (x > -26 && x < 11 && z > 1 && z < 73) {
      const lane = Math.min(laneDistance(x, z), pathDistance(x, z))
      const grit = smooth(0.55 + n(x * 1.13, z * 1.13) * 0.82)
      track.copy(packed).lerp(gravel, grit * 0.57)
      c.lerp(track, 1 - smooth((lane - 0.64) / 1.12))
      let outside = Infinity
      for (const house of dwellings) {
        const dx = Math.max(0, Math.abs(x - house.x) - house.w / 2)
        const dz = Math.max(0, Math.abs(z - house.z) - house.d / 2)
        outside = Math.min(outside, Math.hypot(dx, dz))
      }
      c.lerp(yard, (1 - smooth(outside / 1.45)) * 0.72)
      c.lerp(tidal, (1 - smooth((y - 0.15) / 1.18)) * 0.62)
    }
    if (x > -15 && x < 1 && z > 61 && z < 73)
      for (const plot of [house, shed]) {
        const edge = Math.max(
          Math.abs(x - plot.x) - plot.w / 2,
          Math.abs(z - plot.z) - plot.d / 2,
        )
        c.lerp(skirting, (1 - smooth(edge / 0.92)) * 0.58)
      }
    c.lerp(stone, 1 - smooth((Math.abs(x - creek(z)) - 1.1) / 1.14))
    c.lerp(new T.Color(0xa0916e), 1 - smooth((y - 0.16) / 0.62))
    c.multiplyScalar(0.7 + 0.24 * rng() + 0.4 * n(x * 0.4, z * 0.4))
    colors.push(...c.toArray())
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  project(geometry, false)
  const material = new T.MeshStandardMaterial({
    ...surface('earth'),
    vertexColors: true,
    flatShading: true,
  })
  exposed(material)
  const group = new T.Group()
  const side = Math.sqrt(p.count) - 1
  const span = 75
  // Share all vertex attributes. Only the index buffer and the culling
  // bounds vary between patches, preserving the original terrain seams.
  const point = new T.Vector3()
  for (let z = 0; z < side; z += span)
    for (let x = 0; x < side; x += span) {
      const tile = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(geometry.attributes))
        tile.setAttribute(name, attr)
      const indices: number[] = [],
        box = new T.Box3()
      const end = Math.min(side, x + span)
      for (let row = z; row <= Math.min(side, z + span); row++) {
        for (let column = x; column <= end; column++)
          box.expandByPoint(
            point.fromBufferAttribute(p, row * (side + 1) + column),
          )
        if (row < Math.min(side, z + span))
          indices.push(
            ...land.indices.subarray(
              6 * (row * side + x),
              6 * (row * side + end),
            ),
          )
      }
      tile.setIndex(indices)
      tile.boundingBox = box
      tile.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(tile, material)
      mesh.receiveShadow = true
      group.add(mesh)
    }
  return group
}

export function stream(time: T.IUniform<number>) {
  const geometry = new T.BufferGeometry(),
    points = [],
    indices = []
  for (let i = 0; i <= spring * 2; i++) {
    const z = i * 0.5
    for (const side of [-1, 1]) points.push(creek(z) + side * 1.72, river(z), z)
    const a = i * 2
    if (i) indices.push(a - 2, a, a - 1, a - 1, a, a + 1)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { time, day },
      side: T.DoubleSide,
      vertexShader: `varying vec3 p;
 void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;uniform float time,day;
 void main(){
 float z=p.z+time*1.6;
 float w=sin(z*11.+sin(9.*p.x+z*2.))+sin(5.*p.x-z*4.)+sin(18.*p.x+z*6.);
 vec3 c=mix(vec3(.015,.052,.068),vec3(.1,.21,.256),smoothstep(-1.,1.,w));
 c+=smoothstep(2.36,3.,w)*vec3(.46,.52,.56);
 float fall=1.-smoothstep(1.,4.,abs(p.z-225.));
 float froth=smoothstep(-.5,2.,w)*fall;
 gl_FragColor=vec4(mix(c,vec3(.74,.89,.93),froth)*(.06+.94*day),1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
}

// Blades are batched by patch and culled outside the near field.
export function meadow(
  land: Land,
  viewer: T.IUniform<T.Vector2>,
  extent: T.IUniform<number>,
) {
  const patch = new T.Group(),
    rng = random(381)
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  })
  mat.onBeforeCompile = (s) => {
    s.uniforms.grassViewer = viewer
    s.uniforms.grassExtent = extent
    s.vertexShader =
      'uniform vec2 grassViewer; uniform float grassExtent; varying float grassCoverage;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
        vec2 patchCenter = vec2(-98.,1.) +
          14.*vec2(mod(uv.x,32.),floor(uv.x/32.));
        float range = length(patchCenter-grassViewer);
        grassCoverage = 1. - smoothstep(grassExtent-7.,grassExtent,range);
        #include <project_vertex>`,
      )
    s.fragmentShader =
      'varying float grassCoverage;\n' +
      s.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
        #include <alphatest_fragment>
        if (grassCoverage < .999 &&
            fract(52.9829189 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) > grassCoverage)
          discard;`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal *= faceDirection;',
        )
  }
  vegetationWind(mat, 0.056, 'uv.y')
  for (let pz = -6; pz < 120; pz += 14)
    for (let px = -105; px < 105; px += 14) {
      const points = [],
        colors = [],
        uv = []
      for (let i = 0; i < 930; i++) {
        const x = px + rng() * 14,
          z = pz + rng() * 14,
          h = land.height(x, z)
        if (
          h < 0.46 ||
          cleared(x, z) ||
          pathDistance(x, z) < 0.75 + rng() * 0.75 ||
          hutDistance(x, z) < 0.08 ||
          Math.abs(x - creek(z)) < 1.45
        )
          continue
        const mix = smooth(0.4 + n(x * 0.22, z * 0.22) + rng() * 0.4)
        const c = new T.Color(0x64812f).lerp(new T.Color(0xcaaa54), mix)
        const flower = rng() < 0.023
        for (let j = 0; j < 6; j++) {
          const angle = rng() * 6.28,
            dx = Math.cos(angle),
            dz = Math.sin(angle)
          const X = x + 0.085 * dx,
            Z = z + 0.085 * dz,
            H = h + 0.09 + rng() * 0.15
          points.push(
            X - 0.015 * dz,
            h - 0.07,
            Z + 0.017 * dx,
            X + 0.015 * dz,
            h - 0.07,
            Z - 0.017 * dx,
            X + dx * 0.14,
            H,
            Z + dz * 0.14,
          )
          colors.push(
            c.r * 0.46,
            c.g * 0.48,
            c.b * 0.47,
            c.r * 0.49,
            c.g * 0.48,
            c.b * 0.48,
            c.r,
            c.g,
            c.b,
          )
          uv.push(0, 0, 0, 0, 0, 1)
          if (flower) {
            const tint = z % 7 > 3 ? 0xffd466 : 0xb994ff
            const fl = new T.Color(tint)
            const tx = X + dx * 0.14,
              tz = Z + dz * 0.14
            for (let k = 0; k < 5; k++) {
              const a = angle + k * Math.PI * 0.4
              points.push(
                tx,
                H,
                tz,
                tx + 0.043 * Math.cos(a - 0.51),
                H + 0.022,
                tz + 0.043 * Math.sin(a - 0.51),
                tx + 0.043 * Math.cos(a + 0.51),
                H + 0.028,
                tz + 0.043 * Math.sin(a + 0.51),
              )
              colors.push(0.87, 0.48, 0.09, ...fl.toArray(), ...fl.toArray())
              uv.push(0, 1, 0, 1, 0, 1)
            }
          }
        }
      }
      if (!points.length) continue
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      const patchId = (px + 105) / 14 + 32 * ((pz + 6) / 14)
      for (let i = 0; i < uv.length; i += 2) uv[i] = patchId
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      const normals = new Float32Array(points.length)
      for (let i = 1; i < normals.length; i += 3) normals[i] = 1
      g.setAttribute('normal', new T.BufferAttribute(normals, 3))
      const mesh = new T.Mesh(g, mat)
      mesh.receiveShadow = true
      mesh.userData.center = new T.Vector2(px + 7, pz + 7)
      patch.add(mesh)
    }
  return patch
}
