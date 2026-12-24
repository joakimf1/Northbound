import { CylinderGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'

const stands = new Vector3(), back = new Vector3(), side = new Vector3(), basis = new Matrix4()
/** How a bow in the hand is turned: upright and a little canted, its string toward the archer. */
export function bowTurn(aim: Vector3, out: Quaternion) {
  back.copy(aim).setY(0).normalize().negate()
  stands.set(0, 1, 0).addScaledVector(side.set(0, 1, 0).cross(back).normalize(), 0.18).normalize()
  return out.setFromRotationMatrix(basis.makeBasis(side.crossVectors(stands, back), stands, back))
}
/** Half the thickness of the grip. */
export const bowRadius = 0.016
/** From the middle of the grip to where the arrow passes: over the hand, on the left side of the bow. */
export const arrowRest = new Vector3(-0.0205, 0.056, 0)

// The worn and wielded bows share one asset. Only deform the hand copy.
// In bow.glb the grip is 10 cm forward of the model origin.
export function workingBow(bow: Object3D) {
  const stave = bow.getObjectByName('hunting-bow_limbs') as Mesh
  const string = bow.getObjectByName('hunting-bow_string') as Mesh
  const rest = stave.geometry.getAttribute('position')
  stave.geometry = stave.geometry.clone()
  const bent = stave.geometry.getAttribute('position')
  const cord = new CylinderGeometry(0.0018, 0.0018, 1, 8)
  const halves = [
    new Mesh(cord, string.material),
    new Mesh(cord, string.material),
  ]
  string.visible = false
  bow.add(...halves)
  const centre = new Vector3(),
    end = new Vector3(),
    along = new Vector3(),
    up = new Vector3(0, 1, 0)
  let previous = -1
  return (draw: number, fingers: Vector3, connected: boolean) => {
    if (previous !== draw) {
      previous = draw
      for (let i = 0; i < rest.count; i++) {
        const y = rest.getY(i),
          t = Math.abs(y) / 0.75
        bent.setY(i, y * (1 - 0.095 * t * draw))
        bent.setZ(i, rest.getZ(i) + 0.15 * t * t * draw)
      }
      bent.needsUpdate = true
      stave.geometry.computeVertexNormals()
    }
    if (connected) bow.worldToLocal(centre.copy(fingers))
    else centre.set(0, 0, 0.012)
    for (const [i, line] of halves.entries()) {
      end.set(
        0,
        (i === 0 ? -0.73 : 0.73) * (1 - 0.093 * draw),
        0.005 + 0.142 * draw,
      )
      along.subVectors(end, centre)
      line.position.lerpVectors(centre, end, 0.5)
      line.scale.y = along.length()
      line.quaternion.setFromUnitVectors(up, along.normalize())
    }
  }
}
