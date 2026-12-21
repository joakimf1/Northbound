import { CylinderGeometry, Mesh, Object3D, Vector3 } from 'three'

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
