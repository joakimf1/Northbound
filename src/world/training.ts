import * as T from 'three'
import { course } from './course.ts'

export function addCourse(scene: T.Group) {
  for (const b of course) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(b.w, b.h, b.d),
      new T.MeshStandardMaterial({ color: b.color }),
    )
    mesh.position.set(b.x, b.y, b.z)
    mesh.rotation.x = b.pitch
    scene.add(mesh)
  }
  const grid = new T.GridHelper(20, 20, 0xb99668, 0x927254)
  grid.position.set(0, 0.905, 14)
  scene.add(grid)
}
/** Turns a sheet that faces +Z so that it lies on ground of these slopes. */
export function layFlat(sheet: T.Object3D, east: number, south: number) {
  sheet.rotation.set(-Math.PI / 2 - Math.atan2(south, Math.hypot(1, east)), 0, Math.atan(east), 'ZXY')
}

export function contactShadow(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#fffd')
  gradient.addColorStop(0.32, '#fff9')
  gradient.addColorStop(0.67, '#fff3')
  gradient.addColorStop(1, '#fff0')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1.21, 0.91),
    // Only the alpha matters: a brown tint read as linear colour glowed on
    // ground darker than itself, in shade and at night.
    new T.MeshBasicMaterial({
      color: 0,
      map: new T.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  scene.add(mesh)
  return mesh
}
