import { Box3, Frustum, Matrix4, Vector3, type PerspectiveCamera } from 'three'
import { radius, type Land } from './cove.ts'

// Peak swell is 2.9 * (0.045 + 0.024) m. Leave headroom for roundoff.
const crest = 0.23

// The cove is always loaded. Bound possible water inside it, then check
// where a sightline to more distant water could cross the cove boundary.
export function fjordVisibility(land: Pick<Land, 'height'>) {
  const coast: Box3[] = []
  const exits: Box3[] = []
  const span = 10
  for (let i = -radius; i < radius; i += span) {
    let end = -radius
    for (let x = i; x <= i + span; x++)
      for (let z = radius; z > end; z--)
        if (land.height(x, z) <= crest) {
          end = z
          break
        }
    // A single low vertex can expose parts of its neighbouring triangles.
    coast.push(
      new Box3(
        new Vector3(i, -crest, -radius),
        new Vector3(i + span, crest, end + 1),
      ),
    )
    for (const edge of [-radius, radius]) {
      let alongX = Infinity,
        alongZ = Infinity
      for (let j = i; j <= i + span; j++) {
        alongX = Math.min(alongX, land.height(j, edge))
        alongZ = Math.min(alongZ, land.height(edge, j))
      }
      exits.push(
        new Box3(new Vector3(i, alongX, edge), new Vector3(i + span, 0, edge)),
        new Box3(new Vector3(edge, alongZ, i), new Vector3(edge, 0, i + span)),
      )
    }
  }

  const frustum = new Frustum(),
    matrix = new Matrix4()
  return (camera: PerspectiveCamera) => {
    const { x, y, z } = camera.position
    if (
      Math.max(Math.abs(x), Math.abs(z)) >= radius - 1 ||
      y <= Math.max(crest, land.height(x, z)) + 0.1
    )
      return true
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    for (const box of coast) if (frustum.intersectsBox(box)) return true
    // Every ray from above the waves descends. If it crosses the edge
    // below the terrain, it has already hit opaque ground.
    for (const box of exits) {
      if (box.min.y > y) continue
      box.max.y = y
      if (frustum.intersectsBox(box)) return true
    }
    return false
  }
}
