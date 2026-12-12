import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { random } from '../world/cove.ts'
import { surface } from '../world/grain.ts'
import type { Rig } from './rig.ts'

// Batch rigid accessories by joint and finish, keeping the animated GLB replaceable.
export function outfit(rig: Rig) {
  const rng = random(319)
  const hide = new T.MeshStandardMaterial({
    ...surface('hide'),
    vertexColors: true,
  })
  const brass = new T.MeshStandardMaterial({
    color: 0xe5a853,
    metalness: 0.46,
    roughness: 0.32,
  })
  const fur: T.BufferGeometry[] = []
  function dyed(g: T.BufferGeometry, c: number) {
    const rgb = new T.Color(c)
    const colors = []
    for (let j = 0; j < g.attributes.position!.count; j++)
      colors.push(...rgb.toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    return g
  }
  function attach(parent: T.Bone, parts: T.BufferGeometry[], mat: T.Material) {
    parent.add(new T.Mesh(mergeGeometries(parts), mat))
  }
  for (let i = 0; i < 420; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      r = rng()
    const length = 0.069 + rng() * 0.084
    const tuft = new T.ConeGeometry(0.019 + rng() * 0.024, length, 5)
    tuft.rotateX(Math.PI - 0.44).rotateY(Math.PI / 2 - a)
    tuft.translate(
      x * (0.185 + 0.12 * r),
      0.428 - 0.094 * r - 0.026 * rng(),
      z * (0.146 + 0.068 * r),
    )
    const tone = new T.Color(0x392826).lerp(
      new T.Color(0xd4b28c),
      rng() ** 2 * (1 - r * 0.65),
    )
    fur.push(dyed(tuft, tone.getHex()))
  }
  attach(rig.chest, fur, hide)
  const rim: T.BufferGeometry[] = []
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    rim.push(
      new T.SphereGeometry(0.008, 7, 5).translate(
        0.113 * Math.sin(a),
        0.173,
        0.134 * Math.cos(a),
      ),
    )
  }
  for (let i = 0; i < 2; i++) {
    const arch = new T.TorusGeometry(0.126, 0.006, 6, 26, Math.PI)
      .scale(i ? 1.04 : 0.89, 1.065, 1)
      .translate(0, 0.181, 0)
    rim.push(arch.rotateY((i * Math.PI) / 2))
  }
  attach(rig.head, rim, brass)
  for (const s of [-1, 1]) {
    const limb = s < 0 ? rig.left : rig.right
    const wraps: T.BufferGeometry[] = []
    for (let i = 0; i < 4; i++)
      wraps.push(
        dyed(
          new T.TorusGeometry(0.081 - i * 0.005, 0.008, 5, 18)
            .scale(1, 1.24, 1)
            .rotateX(Math.PI / 2)
            .rotateZ(i % 2 ? 0.32 : -0.32)
            .translate(0, -0.239 - i * 0.043, 0.005),
          0x975736,
        ),
      )
    attach(limb.shin, wraps, hide)
    const studs = []
    for (let j = 0; j < 3; j++)
      for (let k = -2; k <= 2; k++) {
        const a = k * 0.6
        studs.push(
          new T.SphereGeometry(0.008, 6, 4).translate(
            s * (0.101 + 0.006 * j) * Math.cos(a),
            -0.095 + j * 0.054,
            0.113 * Math.sin(a),
          ),
        )
      }
    attach(limb.arm, studs, brass)
  }
  attach(
    rig.hips,
    [
      dyed(
        new RoundedBoxGeometry(0.16, 0.16, 0.094, 2, 0.026).translate(
          0.139,
          -0.016,
          -0.123,
        ),
        0x5a2d20,
      ),
      dyed(
        new RoundedBoxGeometry(0.164, 0.084, 0.043, 2, 0.014).translate(
          0.139,
          0.018,
          -0.164,
        ),
        0x9d5430,
      ),
    ],
    hide,
  )
  attach(
    rig.hips,
    [
      new T.SphereGeometry(0.014).translate(0.139, 0, -0.186),
      new T.TorusGeometry(0.036, 0.009, 6, 8).translate(0, 0.075, -0.154),
    ],
    brass,
  )
}

export function embroidery() {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1024
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#911d21'
  ctx.fillRect(0, 0, 512, 1024)
  ctx.strokeStyle = '#d09045'
  for (const w of [18, 35]) {
    ctx.lineWidth = w === 18 ? 10 : 3
    ctx.strokeRect(w, -50, 512 - 2 * w, 1040 - w)
  }
  // Symmetric wing feathers and a single raven head.
  ctx.fillStyle = '#e2ab59'
  for (let i = 0; i < 2; i++) {
    ctx.save()
    if (i) {
      ctx.translate(512, 0)
      ctx.scale(-1, 1)
    }
    ctx.fill(
      new Path2D(
        'M250 423 L75 271 L114 381 L231 461 L127 408 L157 465 L224 490 L167 487 L197 527 L239 519 L195 662 L250 594 Z',
      ),
    )
    ctx.restore()
  }
  ctx.fill(
    new Path2D('M229 432 L235 348 L264 327 L319 371 L270 366 L279 432 Z'),
  )
  ctx.fillStyle = '#44161a'
  ctx.fillRect(254, 347, 10, 8)
  const rng = random(177)
  for (let i = 0; i < 60000; i++) {
    ctx.fillStyle = i % 2 ? '#2b101122' : '#fedfa413'
    ctx.fillRect(rng() * 512, rng() * 1024, 1, 6)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
