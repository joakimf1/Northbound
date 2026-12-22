import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const material = new T.MeshStandardMaterial({vertexColors: true, roughness: .93})
export const oval = (x: number, y: number, z: number) => new T.SphereGeometry(1,16,12).scale(x,y,z)

export function batch() {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tone = new T.Color(color)
    const p = g.attributes.position!
    const shades = new Float32Array(p.count*3)
    for (let i=0; i<p.count; i++) {
      const k = .96 + .1*Math.sin(i*17.5) + .25*p.getY(i)
      shades.set([tone.r*k,tone.g*k,tone.b*k],i*3)
    }
    g.setAttribute('color', new T.BufferAttribute(shades,3))
    parts.push(g.translate(x,y,z))
  }
  type Point = [number,number,number]
  function limb(a: Point,b: Point,r: number,end: number,color: number) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b)
    const axis = to.clone().sub(from)
    const segment = new T.CylinderGeometry(end,r,axis.length(),9)
    segment.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
    const mid = from.lerp(to,.5)
    add(segment,color,mid.x,mid.y,mid.z)
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts),material)
    for(const g of parts)g.dispose()
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  return {add,limb,finish}
}
