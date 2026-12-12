// TEMPORARY avatar: a capsule matching the collision body, with a chest plate
// and visor showing facing. Replaced by a licensed rigged humanoid in M1.
import * as T from 'three'
import type { CapsuleSpec } from '../physics/rapier.ts'

export function createPlaceholderAvatar(capsule: CapsuleSpec) {
  const root = new T.Group()
  root.name = 'temporary:placeholder-avatar'
  const cloth = new T.MeshStandardMaterial({ color: 0x6d7a80, roughness: 0.85 })
  const trim = new T.MeshStandardMaterial({ color: 0xc9a46a, roughness: 0.5 })
  const body = new T.Mesh(
    new T.CapsuleGeometry(
      capsule.radius,
      capsule.height - 2 * capsule.radius,
      8,
      20,
    ),
    cloth,
  )
  body.position.y = capsule.height / 2
  // Facing markers sit on local negative Z, the forward direction.
  const chest = new T.Mesh(new T.BoxGeometry(0.34, 0.3, 0.06), trim)
  chest.position.set(0, capsule.height * 0.68, -capsule.radius + 0.01)
  const visor = new T.Mesh(new T.BoxGeometry(0.26, 0.06, 0.08), trim)
  visor.position.set(0, capsule.height * 0.88, -capsule.radius + 0.04)
  for (const mesh of [body, chest, visor]) {
    mesh.castShadow = true
    root.add(mesh)
  }
  return root
}
