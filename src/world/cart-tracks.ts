import { BufferAttribute, type BufferGeometry } from 'three'
import { trail } from './cove.ts'
import { road } from './hrafnfjord.ts'

// Interpolate the vector to the road, not the unsigned distance. This keeps
// both wheel grooves distinct when the centre crosses a terrain triangle.
export function cartTracks(g: BufferGeometry) {
  const p = g.attributes.position!
  const lane = new Float32Array(p.count * 3)
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), z=p.getZ(i)
    if (z<4) continue
    let dx=x-trail(z), dz=0
    if (z>365 || x>175) {
      const route=road(x,z)
      if (route.distance<Math.abs(dx)) {
        dx=route.offsetX
        dz=route.offsetZ
      }
    }
    if (dx*dx+dz*dz>16) continue
    lane.set([dx,dz,Math.min(1,(z-4)/3)],i*3)
  }
  g.setAttribute('cartLane',new BufferAttribute(lane,3))
}
