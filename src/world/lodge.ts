import { lamps as lampLevel } from './daylight.ts'
import { project, surface } from './grain.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hut, random } from './cove.ts'

export function lodge() {
  const root = new T.Group(),
    parts: T.BufferGeometry[] = [],
    rng = random(234)
  const timber = 0x603724,
    edge = 0xa46535
  function add(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
  ) {
    const c = new T.Color(color).multiplyScalar(0.75 + 0.48 * rng())
    const rgb = []
    for (let i = 0; i < g.attributes.position!.count; i++)
      rgb.push(...c.toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    parts.push(g.translate(x, y, z))
  }
  function beam(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c = timber,
    angle = 0,
  ) {
    add(new T.BoxGeometry(w, h, d).rotateZ(angle), c, x, y, z)
  }
  const { x, y, z } = hut
  beam(x, y - 0.21, z, 6.35, 0.6, 7.2, 0x554b43)
  for (let j = 0; j < 22; j++) {
    const height = y + 0.19 + j * 0.232
    const width = j < 12 ? 6.62 : 6.45 - (j - 12) * 0.62
    for (const side of [-1, 1]) {
      add(
        new T.CylinderGeometry(0.143, 0.138, width, 10).rotateZ(Math.PI / 2),
        timber,
        x,
        height,
        z + side * 3.35,
      )
      if (j < 12)
        add(
          new T.CylinderGeometry(0.146, 0.144, 7.25, 10).rotateX(Math.PI / 2),
          timber,
          x + side * 3,
          height,
          z,
        )
    }
  }
  for (const s of [-1, 1]) {
    beam(x + 1.82 * s, y + 3.91, z, 4.72, 0.28, 8.45, 0x302c28, -s * 0.625)
    for (let i = 0; i < 30; i++) {
      beam(
        x + 1.82 * s,
        y + 4.11 + rng() * 0.07,
        z - 4 + i * 0.276,
        4.79,
        0.22,
        0.31,
        0x53603a,
        -s * 0.625,
      )
    }
    beam(x + 3.73 * s, y + 2.7, z, 0.24, 0.32, 8.68, edge)
    for (const end of [-1, 1]) {
      beam(
        x + 1.56 * s,
        y + 4.26,
        z + end * 4.22,
        5.97,
        0.26,
        0.23,
        edge,
        -s * 0.625,
      )
      beam(x + 2.87 * s, y + 1.34, z + end * 3.66, 0.26, 2.9, 0.26, edge)
      beam(x + 2.87 * s, y + 2.34, z + end * 3.66, 0.32, 0.12, 0.32, 0x302821)
    }
  }
  beam(x, y + 5.44, z, 0.23, 0.26, 8.6, edge)
  for (let i = 0; i < 8; i++)
    beam(x + 1.3, y + 4.3 + i * 0.22, z - 0.65, 0.78, 0.214, 0.75, 0x676163)
  const front = z + 3.53
  for (let j = -3; j <= 3; j++)
    beam(x + j * 0.17, y + 1.12, front, 0.163, 2.1, 0.14, 0x472413)
  for (const s of [-1, 1]) {
    beam(x + 0.68 * s, y + 1.13, front, 0.16, 2.31, 0.31, edge)
    beam(x, y + 1.12 + s * 0.67, front + 0.09, 1.14, 0.093, 0.08, 0x231819)
  }
  beam(x, y + 2.25, front, 1.76, 0.23, 0.32, edge)
  beam(x, y + 0.08, front + 0.22, 1.73, 0.16, 0.69)
  // Project the porch beyond the facade so it casts a shadow over the entry.
  for (const s of [-1, 1]) {
    beam(
      x + s * 0.56,
      y + 2.67,
      front + 0.37,
      1.35,
      0.15,
      1.16,
      timber,
      -s * 0.5,
    )
    beam(
      x + s * 0.56,
      y + 2.69,
      front + 0.95,
      1.42,
      0.135,
      0.125,
      edge,
      -s * 0.5,
    )
    beam(x + s * 0.78, y + 2.32, front + 0.37, 0.14, 0.15, 1.12, edge)
    add(
      new T.BoxGeometry(0.112, 0.12, 0.85).rotateX(-0.75),
      timber,
      x + s * 0.78,
      y + 2.02,
      front + 0.37,
    )
    for (const k of [-1, 1]) {
      const sx = x + s * 1.82 + k * 0.64
      for (let j = -1; j <= 1; j++)
        beam(sx + j * 0.093, y + 1.49, front, 0.09, 1.14, 0.15, 0x374543)
      for (const t of [-1, 1])
        beam(sx, y + 1.49 + t * 0.39, front + 0.09, 0.33, 0.072, 0.07, edge)
    }
    beam(x + s * 1.82, y + 0.86, front + 0.1, 1.24, 0.13, 0.34, edge)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6 - j; i++) {
        const X = x + s * (1.33 + i * 0.19 + j * 0.095),
          Y = y + 0.17 + j * 0.161
        add(
          new T.CylinderGeometry(0.092, 0.095, 0.41, 9).rotateX(Math.PI / 2),
          timber,
          X,
          Y,
          front + 0.113,
        )
        add(
          new T.CylinderGeometry(0.075, 0.078, 0.014, 9).rotateX(Math.PI / 2),
          0xd39b60,
          X,
          Y,
          front + 0.32,
        )
      }
  }
  beam(x, y + 2.36, front + 0.67, 0.04, 0.37, 0.04, 0x221c17)
  const hot = new T.MeshBasicMaterial({ color: new T.Color(2.8, 1.26, 0.3) })
  function windowPane(X: number, Y: number, Z: number, side = false) {
    const pane = new T.Mesh(
      new T.BoxGeometry(side ? 0.06 : 0.81, 0.98, side ? 0.81 : 0.06),
      hot,
    )
    pane.position.set(X, Y, Z)
    root.add(pane)
    for (const i of [-1, 0, 1]) {
      beam(
        X + (side ? 0 : i * 0.45),
        Y,
        Z + (side ? i * 0.45 : 0),
        side ? 0.12 : 0.077,
        1.14,
        side ? 0.077 : 0.12,
      )
      beam(X, Y + i * 0.53, Z, side ? 0.12 : 1, 0.095, side ? 1 : 0.12)
    }
  }
  for (const s of [-1, 1]) {
    windowPane(x + s * 1.82, y + 1.49, front)
    windowPane(x + 3.18, y + 1.42, z + s * 1.61, true)
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#ffdda4')
  gradient.addColorStop(0.15, '#ff892683')
  gradient.addColorStop(1, '#ff631000')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const glow = new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas),
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const lamps: T.PointLight[] = []
  const glass = new T.MeshBasicMaterial({
    color: 0xff902f,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  function lantern(X: number, Y: number, Z: number, intensity: number) {
    const bulb = new T.Mesh(new T.CylinderGeometry(0.107, 0.14, 0.32, 8), glass)
    bulb.position.set(X, Y, Z)
    root.add(bulb)
    for (const sign of [-1, 1])
      beam(X, Y + sign * 0.18, Z, 0.32, 0.055, 0.32, 0x291e18)
    for (const dx of [-0.1, 0.1])
      for (const dz of [-0.1, 0.1])
        beam(X + dx, Y, Z + dz, 0.021, 0.35, 0.021, 0x2d2420)
    const light = new T.PointLight(0xff7622, intensity, 8, 1.7)
    light.position.set(X, Y, Z)
    light.userData.power = intensity
    lamps.push(light)
    root.add(light)
    const halo = new T.Sprite(glow)
    halo.position.copy(light.position)
    halo.scale.setScalar(1.34)
    root.add(halo)
  }
  lantern(x, y + 2.02, front + 0.68, 16)
  for (const [X, Z] of [
    [-2.25, 6],
    [2.45, 16],
    [-1.21, -5.6],
  ] as const) {
    const Y = Z === 16 ? 3.52 : Z === 6 ? 2.64 : 1.88
    if (Z > 0) beam(X, Y - 1.24, Z, 0.18, 2.12, 0.18)
    lantern(X, Y, Z, 17)
  }
  for (const s of [-1, 1]) {
    beam(x + 1.1 * s, y + 3.53, front, 0.14, 3.1, 0.14, edge, s * 0.65)
    beam(x + s * 0.68, y + 1.36, front + 0.18, 0.066, 1.94, 0.05, 0xde964d)
    for (let i = 0; i < 7; i++)
      beam(
        x + s * 0.68,
        y + 0.54 + 0.23 * i,
        front + 0.22,
        0.075,
        0.075,
        0.075,
        0xb37b43,
        0.785,
      )
  }
  beam(x, y + 2.97, front, 6.2, 0.18, 0.32, edge)
  beam(x + 0.37, y + 1.11, front + 0.17, 0.09, 0.16, 0.11, edge)
  const geometry = mergeGeometries(parts)
  const mesh = new T.Mesh(
    project(geometry, true),
    new T.MeshStandardMaterial({
      vertexColors: true,
      ...surface('wood'),
    }),
  )
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  return {
    root,
    lamps,
    update(t: number) {
      glow.opacity = lampLevel.value
      hot.color.setRGB(
        0.08 + 2.72 * lampLevel.value,
        0.052 + 1.21 * lampLevel.value,
        0.036 + 0.264 * lampLevel.value,
      )
      glass.opacity = 0.08 + 0.24 * lampLevel.value
      lamps.forEach((l, i) => {
        l.intensity =
          l.userData.power *
          lampLevel.value *
          (1 + 0.075 * Math.sin(8 * t + i) + 0.05 * Math.cos(15 * t))
      })
    },
  }
}
