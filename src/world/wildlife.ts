import * as T from 'three'
import { day } from './daylight.ts'
import { regionHeight } from './region.ts'
import { creek, hutDistance, random } from './cove.ts'
import { cleared } from './sites.ts'
import { swellAt, swellShader } from './waves.ts'
import { wildlifeActivity, windStrength } from './weather.ts'
import { FishJumps, channels, ringTime } from './fish-jumps.ts'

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

/** Where a leap would hit the pier, the boats' berths or East Landing. */
function nearMoorings(x: number, z: number) {
  return (Math.abs(x) < 4.6 && z > -11) || (x > 16 && x < 26 && z > -29 && z < -16)
}

export interface Splash {
  x: number
  z: number
  /** 0–1 loudness; the fish leaving the water is softer than its fall back. */
  size: number
}

export function wildlife(time: T.IUniform<number>) {
  const root = new T.Group()
  const fish = new T.InstancedMesh(
    fishGeometry(),
    new T.MeshStandardMaterial({
      color: 0x65807c,
      metalness: 0.48,
      roughness: 0.33,
      side: T.DoubleSide,
    }),
    channels,
  )
  // Rings on the water: one instance per leap, its age in an attribute.
  const ringGeometry = new T.PlaneGeometry(2, 2, 6, 6).rotateX(-Math.PI / 2)
  const ringAge = new T.InstancedBufferAttribute(new Float32Array(channels), 1)
  ringAge.setUsage(T.DynamicDrawUsage)
  ringGeometry.setAttribute('age', ringAge)
  const rippleMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { swellTime: time, windStrength, day },
    vertexShader:
      swellShader +
      `
      attribute float age;
      varying vec2 q;
      varying float fade;
      void main() {
        q = uv*2.-1.;
        fade = 1.-age;
        vec4 point = modelMatrix * instanceMatrix * vec4(position,1.);
        point.y = swell(point.xz) + .064;
        gl_Position = projectionMatrix * viewMatrix * point;
      }`,
    fragmentShader: `
      varying vec2 q;
      varying float fade;
      uniform float day;
      void main() {
        float d = length(q);
        float edge = 1.-smoothstep(.014,.056,abs(d-.74));
        float inner = 1.-smoothstep(.012,.04,abs(d-.49));
        gl_FragColor = vec4(.68,.82,.84,(edge+inner*.46)*.62*fade*(.25+.75*day));
        #include <colorspace_fragment>
      }`,
  })
  const ripple = new T.InstancedMesh(ringGeometry, rippleMaterial, channels)
  // Spray thrown up as the fish leaves the water and as it falls back.
  const dropsPer = 12
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xd4e4e6, transparent: true, opacity: 0.8 }),
    channels * dropsPer * 2,
  )
  const leaps = new FishJumps(
    (x, z) => -regionHeight(x, z),
    nearMoorings,
  )
  const seen = new Map<number, { out: boolean; back: boolean; start: number }>()
  const splashes: Splash[] = []
  const place = new T.Object3D()
  const wing = new T.CircleGeometry(1, 7).rotateX(-Math.PI / 2)
  const insects = new T.InstancedMesh(
    wing,
    new T.MeshLambertMaterial({
      side: T.DoubleSide,
      color: 0xffffff,
    }),
    50,
  )
  insects.visible = false
  for (const mesh of [fish, ripple, drops, insects]) {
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
    /** Splashes since the last update, for sounds. */
    splashes,
    update(x: number, z: number) {
      const t = time.value
      splashes.length = 0
      const calm = day.value > 0.12 && windStrength.value < 1.95
      const now = leaps.update(t, x, z, calm)
      fish.count = ripple.count = now.length
      let d = 0
      now.forEach((leap, i) => {
        const { age, air, size, height, reach, yaw } = leap
        const key = leap.channel
        const start = t - age
        let state = seen.get(key)
        if (!state || Math.abs(state.start - start) > 0.05) {
          state = { out: false, back: false, start }
          seen.set(key, state)
        }
        if (!state.out) {
          state.out = true
          splashes.push({ x: leap.x, z: leap.z, size: 0.35 * size })
        }
        if (!state.back && age >= air) {
          state.back = true
          splashes.push({ x: leap.x + Math.sin(yaw) * reach, z: leap.z + Math.cos(yaw) * reach, size: size })
        }
        // The fish: up out of the water and over in an arc, nose first.
        const k = Math.min(1, age / air)
        const along = (k - 0.5) * reach
        const px = leap.x + Math.sin(yaw) * (along + reach / 2),
          pz = leap.z + Math.cos(yaw) * (along + reach / 2)
        const shown = age < air
        place.position.set(
          px,
          swellAt(px, pz, t, windStrength.value) + height * Math.sin(Math.PI * k) - 0.08 * size,
          pz,
        )
        place.rotation.set(-0.95 * Math.cos(Math.PI * k), yaw, 0.15, 'YXZ')
        place.scale.setScalar(shown ? size : 0)
        place.updateMatrix()
        fish.setMatrixAt(i, place.matrix)
        // Rings where it went back in, spreading and fading.
        const ringAge = Math.max(0, age - air * 0.8) / ringTime
        place.position.set(leap.x + Math.sin(yaw) * reach, 0, leap.z + Math.cos(yaw) * reach)
        place.rotation.set(0, 0, 0)
        place.scale.setScalar((0.19 + ringAge * 1.28) * (0.6 + 0.4 * size) * (age > air * 0.8 ? 1 : 0))
        place.updateMatrix()
        ripple.setMatrixAt(i, place.matrix)
        ;(ripple.geometry.getAttribute('age') as T.InstancedBufferAttribute).setX(i, Math.min(1, ringAge))
        // Spray: a short burst at each end of the arc.
        for (const [x0, z0, since, strength] of [
          [leap.x, leap.z, age, 0.6],
          [leap.x + Math.sin(yaw) * reach, leap.z + Math.cos(yaw) * reach, age - air, 1],
        ] as const) {
          if (since < 0 || since > 0.7) continue
          for (let j = 0; j < dropsPer; j++, d++) {
            const a = j * 2.39996 + leap.channel,
              out = (0.35 + ((j * 7) % 5) * 0.12) * size * strength
            const up = (1.3 + ((j * 3) % 4) * 0.35) * strength * Math.sqrt(size)
            place.position.set(
              x0 + Math.cos(a) * out * since * 1.6,
              swellAt(x0, z0, t, windStrength.value) + up * since - 4.9 * since * since,
              z0 + Math.sin(a) * out * since * 1.6,
            )
            const r = 0.022 * size * (1 - since / 0.7)
            place.scale.setScalar(place.position.y < -0.05 ? 0 : r)
            place.updateMatrix()
            drops.setMatrixAt(d, place.matrix)
          }
        }
      })
      drops.count = d
      fish.visible = ripple.visible = now.length > 0
      drops.visible = d > 0
      fish.instanceMatrix.needsUpdate = ripple.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true
      ;(ripple.geometry.getAttribute('age') as T.InstancedBufferAttribute).needsUpdate = true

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
