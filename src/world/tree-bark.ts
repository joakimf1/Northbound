import * as T from 'three'
import { surface } from './grain.ts'

// The UV axes follow the stem, along which the bark repeats every metre or
// two. The lowest rings flare into roots without moving the collision axis or
// the crown.
export function pineStem(sides = 16, rings = 8) {
  const g = new T.CylinderGeometry(.003,.021,1,sides,rings,true).translate(0,.48,0)
  const {position:p,uv} = g.attributes
  const colours = []
  for(let i=0;i<p!.count;i++){
    const y=p!.getY(i), x=p!.getX(i), z=p!.getZ(i)
    const a=Math.atan2(x,z)
    const flare = Math.exp(-Math.max(0,y)*18)
    const r=1+.047*Math.sin(3*a+9*y)+flare*(.51+.32*Math.cos(5*a))
    p!.setXYZ(i,x*r+.011*y*y,y,z*r)
    uv!.setXY(i,y*8,uv!.getX(i))
    const c=new T.Color(0x857064).lerp(new T.Color(0x565837),flare)
    c.multiplyScalar(.89+.13*Math.cos(5*a+y*11))
    colours.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  g.computeVertexNormals()
  return g
}

export function pineBark() {
  return new T.MeshStandardMaterial({ ...surface('bark'), vertexColors:true, roughness:1.3 })
}
