import * as T from 'three'
import { day } from './daylight.ts'
import { regionHeight } from './region.ts'
import { creek, hutDistance, random } from './cove.ts'
import { cleared } from './sites.ts'
import { swellAt, swellShader } from './waves.ts'
import { wildlifeActivity, windStrength } from './weather.ts'

function fishGeometry() {
  // Model the body along +Z, with a tapered tail and folded dorsal fin.
  const hull = new T.SphereGeometry(1, 12, 8).scale(0.067, 0.094, 0.29)
  const positions = hull.attributes.position!
  for (let i = 0; i < positions.count; i++) {
    const taper = 0.81 + positions.getZ(i) * 0.83
    positions.setX(i, positions.getX(i) * taper)
    positions.setY(i, positions.getY(i) * taper)
  }
  const geometry = hull.toNonIndexed()
  hull.dispose()
  const vertices = Array.from(geometry.attributes.position!.array)
  geometry.dispose()
  vertices.push(
    0,
    0,
    -0.23,
    0,
    0.14,
    -0.42,
    0,
    0.015,
    -0.36,
    0,
    0,
    -0.23,
    0,
    0.015,
    -0.36,
    0,
    -0.11,
    -0.43,
    0,
    0.065,
    0.06,
    0,
    0.14,
    -0.078,
    0,
    0.054,
    -0.155,
  )
  const fish = new T.BufferGeometry()
  fish.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  fish.computeVertexNormals()
  return fish
}

export function wildlife(time: T.IUniform<number>) {
  const root = new T.Group()
  const fish = new T.Mesh(
    fishGeometry(),
    new T.MeshStandardMaterial({
      color: 0x65807c,
      metalness: 0.48,
      roughness: 0.33,
      side: T.DoubleSide,
    }),
  )
  const rippleMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { age: { value: 0 }, swellTime: time, windStrength, day },
    vertexShader:
      swellShader +
      `
      varying vec2 q;
      void main() {
        q = uv*2.-1.;
        vec4 point = modelMatrix * vec4(position,1.);
        point.y = swell(point.xz) + .064;
        gl_Position = projectionMatrix * viewMatrix * point;
      }`,
    fragmentShader: `
      varying vec2 q;
      uniform float age,day;
      void main() {
        float d = length(q);
        float edge = 1.-smoothstep(.014,.056,abs(d-.74));
        float inner = 1.-smoothstep(.012,.04,abs(d-.49));
        gl_FragColor = vec4(.68,.82,.84,(edge+inner*.46)*.62*(1.-age)*day);
        #include <colorspace_fragment>
      }`,
  })
  const ripple = new T.Mesh(
    new T.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2),
    rippleMaterial,
  )
  const wing = new T.CircleGeometry(1, 7).rotateX(-Math.PI / 2)
  const insects = new T.InstancedMesh(
    wing,
    new T.MeshLambertMaterial({
      side: T.DoubleSide,
      color: 0xffffff,
    }),
    50,
  )
  fish.visible = ripple.visible = insects.visible = false
  for (const mesh of [fish, ripple, insects]) {
    mesh.layers.set(1)
    mesh.frustumCulled = false
    root.add(mesh)
  }

  const cellSize = 9
  let cellX = Infinity,
    cellZ = Infinity
  const anchors: { x: number; y: number; z: number; phase: number }[] = []
  const insectBody = new T.Object3D(),
    insectWing = new T.Object3D()
  const color = new T.Color()
  function setAnchors(x: number, z: number) {
    cellX = x
    cellZ = z
    anchors.length = 0
    for (let i = x - 2; i <= x + 2; i++)
      for (let j = z - 2; j <= z + 2; j++) {
        const rng = random(57 + i * 4217 + j * 10651)
        const px = (i + 0.18 + rng() * 0.64) * cellSize
        const pz = (j + 0.18 + rng() * 0.64) * cellSize
        const y = regionHeight(px, pz)
        if (
          y < 0.7 ||
          y > 84 ||
          cleared(px, pz, 1.5) ||
          hutDistance(px, pz) < 1.2 ||
          (pz > 0 && pz < 354 && Math.abs(px - creek(pz)) < 1.8)
        )
          continue
        anchors.push({ x: px, y, z: pz, phase: rng() * Math.PI * 2 })
        color.set(rng() > 0.45 ? 0xead2a1 : 0xba784a)
        insects.setColorAt(2 * (anchors.length - 1), color)
        insects.setColorAt(2 * anchors.length - 1, color)
      }
    insects.instanceColor?.setUsage(T.DynamicDrawUsage)
    if (insects.instanceColor) insects.instanceColor.needsUpdate = true
  }

  return {
    root,
    update(x: number, z: number) {
      const t = time.value
      // Alternate feeding spots either side of the pier, in sampled deep water.
      const cycle = Math.floor(t / 6.7)
      const side = cycle % 2 ? 1 : -1
      const spotX = side * (3.35 + 0.45 * Math.sin(cycle * 2.7))
      const spotZ = -8.1 - 1.1 * Math.cos(cycle * 1.8)
      const age = t % 6.7
      const nearby =
        day.value > 0.25 &&
        windStrength.value < 1.95 &&
        Math.hypot(x - spotX, z - spotZ) < 31
      fish.visible = nearby && age < 0.66
      ripple.visible = nearby && age >= 0.53 && age < 2.35
      if (fish.visible) {
        const jump = age / 0.66
        const px = spotX + side * (jump - 1) * 1.12
        const pz = spotZ + (jump - 1) * 0.52
        fish.position.set(
          px,
          swellAt(px, pz, t, windStrength.value) +
            0.38 * Math.sin(Math.PI * jump) -
            0.08,
          pz,
        )
        fish.rotation.set(
          -0.83 * Math.cos(Math.PI * jump),
          Math.atan2(side * 1.12, 0.52),
          0.15,
        )
      }
      if (ripple.visible) {
        const spread = (age - 0.53) / 1.82
        rippleMaterial.uniforms.age!.value = spread
        ripple.position.set(spotX, 0, spotZ)
        ripple.scale.setScalar(0.19 + spread * 1.28)
      }

      insects.visible = wildlifeActivity.value > 0.17 && z > 6
      if (!insects.visible) return
      const ix = Math.floor(x / cellSize),
        iz = Math.floor(z / cellSize)
      if (ix !== cellX || iz !== cellZ) setAnchors(ix, iz)
      insects.count = anchors.length * 2
      anchors.forEach((anchor, i) => {
        const pulse = t * 2.4 + anchor.phase
        const px = anchor.x + Math.cos(pulse) * 0.67
        const pz = anchor.z + Math.sin(pulse) * 0.54
        const fade =
          1 - T.MathUtils.smoothstep(Math.hypot(x - px, z - pz), 12, 17)
        insectBody.position.set(
          px,
          anchor.y + 0.74 + 0.29 * Math.sin(pulse * 1.52),
          pz,
        )
        insectBody.rotation.y = -pulse
        insectBody.updateMatrix()
        const flap = 0.34 + 0.87 * Math.sin(t * 27 + anchor.phase)
        for (const side of [-1, 1]) {
          insectWing.position.set(
            side * 0.028 * Math.cos(flap),
            0.028 * Math.sin(flap),
            0,
          )
          insectWing.rotation.z = side * flap
          insectWing.scale.set(0.032 * fade, 0.02 * fade, 0.049 * fade)
          insectWing.updateMatrix()
          insects.setMatrixAt(
            2 * i + (side > 0 ? 1 : 0),
            insectWing.matrix.premultiply(insectBody.matrix),
          )
        }
      })
      insects.instanceMatrix.needsUpdate = true
    },
  }
}
