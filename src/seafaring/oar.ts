import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function oarGeometry() {
  const blade = new T.BoxGeometry(0.164, 0.043, 0.39).translate(0, 0, 1.59)
  const shaft = new T.CylinderGeometry(0.017, 0.024, 1.57, 8)
    .rotateX(Math.PI / 2)
    .translate(0, 0, 0.685)
  const geometry = mergeGeometries([shaft, blade])!
  shaft.dispose()
  blade.dispose()
  return geometry
}
