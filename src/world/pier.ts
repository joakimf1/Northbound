import { exposed } from './weather.ts'
import { surface } from './grain.ts'
import { posts } from './course.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { markerId } from './physics.ts'

export function addPier(scene: T.Scene) {
  const timbers: T.BufferGeometry[] = []
  const paint = (part: T.BufferGeometry, hex: number, brightness = 1) => {
    const color = new T.Color(hex).multiplyScalar(brightness)
    const rgb = new Float32Array(part.attributes.position!.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    part.setAttribute('color', new T.BufferAttribute(rgb, 3))
    timbers.push(part)
  }
  for (let i = 0; i < 32; i++) {
    const plank = new T.BoxGeometry(2.65 + 0.045 * Math.cos(i * 5), 0.14, 0.303)
    const { position, normal, uv } = plank.attributes
    for (let v = 0; v < position!.count; v++) {
      const x = position!.getX(v),
        y = position!.getY(v),
        z = position!.getZ(v)
      const breadth = Math.abs(normal!.getY(v)) > 0.5 ? z : y
      uv!.setXY(v, x * 0.43 + i * 0.371, breadth * 1.55 + i * 0.213)
    }
    paint(
      plank.translate(0, 0.83, 4 - i * 0.32),
      0x725744,
      0.84 + 0.17 * Math.sin(i * 12),
    )
  }
  for (const { x, z } of posts) {
    paint(
      new T.CylinderGeometry(0.125, 0.16, 2.5, 14).translate(x, 0.38, z),
      0x513425,
    )
    for (let j = 0; j < 5; j++) {
      paint(
        new T.TorusGeometry(0.133, 0.022, 6, 20)
          .rotateX(Math.PI / 2)
          .translate(x, 1.19 + j * 0.043, z),
        0xb19060,
      )
    }
  }
  const deckMaterial = new T.MeshStandardMaterial({
    vertexColors: true,
    ...surface('wood'),
  })
  exposed(deckMaterial, {
    absorption: 1.45,
    damp: 0.21,
    wetRoughness: 0.14,
    poolLight: 0.28,
  })
  const planks = new T.Mesh(mergeGeometries(timbers), deckMaterial)
  planks.castShadow = planks.receiveShadow = true
  scene.add(planks)
  const marker = new T.Group()
  marker.name = markerId
  marker.position.set(-5.7, 0, -12)
  const hull = new T.Mesh(
    new T.SphereGeometry(0.44),
    new T.MeshStandardMaterial({ color: 0xa4331c }),
  )
  hull.scale.y = 0.7
  const staff = new T.Mesh(
    new T.CylinderGeometry(0.035, 0.06, 1.6),
    new T.MeshStandardMaterial({ color: 0x402e21 }),
  )
  staff.position.y = 0.8
  marker.add(hull, staff)
  scene.add(marker)
  return marker
}
