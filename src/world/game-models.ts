import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const dark = 0x231b19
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

// The canine, bear and hare share chest-local pivots. Scale the shorter
// animals after assembly to keep the gait, ground contact and shoulders aligned.
export function woodlandModel(kind: string) {
  const bear = kind==='bear', hare = kind==='hare', fox = kind==='fox'
  const coat = bear ? 0x543522 : hare ? 0x947453 : fox ? 0xb54a1b : 0x766f68
  const mane = bear ? 0x3c261b : hare ? 0x73543c : fox ? 0x963614 : 0x46484c
  const bib = bear ? 0x9a7350 : 0xe3d6b9
  const body = batch()
  const depth = bear ? .43 : hare ? .37 : .255
  const width = bear ? .335 : hare ? .26 : .195
  body.add(oval(.61,depth,width),coat,0,.012,0)
  body.add(oval(.34,depth*(hare?1.48:1.08),width*1.06),coat,-.355,hare?-.04:.012,0)
  body.add(oval(.324,depth*1.19,width*1.03),mane,.29,.048,0)
  body.add(oval(.22,depth*.82,width*.94).rotateZ(-.28),bear?coat:bib,.391,-.043,0)
  // A darker saddle tapering to the rump.
  if (!hare) body.add(oval(.51,depth*.68,width*.93).rotateZ(.085),mane,-.066,depth*.38,0)
  const trunk=body.finish()
  const skull=batch()
  const h=hare?.46:bear?.112:.236
  const r=hare?.258:bear?.224:.171
  skull.add(oval(.195,bear?.28:.297,r*.95).rotateZ(-.58),coat,.09,h*.52,0)
  skull.add(oval(r*1.1,r,r*.95),coat,.31,h,0)
  const snout = hare?.56:bear?.635:.673
  skull.limb([.35,h-.02,0],[snout,h-.107,0],r*.73,hare?.095:.069,bib)
  skull.add(oval(.045,.045,.072),dark,snout,h-.092,0)
  if (!hare) {
    skull.add(oval(.149,.025,.07).rotateZ(-.22),dark,snout-.129,h-.123,0)
    skull.add(oval(.145,.036,.067).rotateZ(-.22),bib,snout-.144,h-.153,0)
  }
  for(const side of [-1,1]){
    const z=side*r
    skull.add(oval(.038,.026,.024),dark,.31+r*.66,h+.024,z*.71)
    skull.add(oval(.01,.009,.009),0xffcf72,.31+r*.66+.016,h+.029,z*.81)
    skull.add(oval(.073,.022,.042).rotateZ(.22),mane,.31+r*.5,h+.071,z*.75)
    if (bear || hare) {
      const length = hare?.4:.079
      const ear=oval(.08,length,.059).rotateZ(hare?.35:0).rotateX(.23*side)
      skull.add(ear,mane,hare?.129:.2,h+r*.82+length*.54,z*.67)
      skull.add(oval(.044,length*.78,.04).rotateZ(hare?.35:0).rotateX(.23*side),
        hare?0xb78872:dark,hare?.18:.242,h+r*.82+length*.54,z*.72)
    } else {
      skull.add(new T.ConeGeometry(.095,fox?.276:.201,12).rotateX(side*.29),mane,.245,h+.177,z*.67)
      skull.add(new T.ConeGeometry(.061,.16,10).rotateX(side*.29),bib,.283,h+.17,z*.68)
      skull.add(oval(.125,.081,.045).rotateZ(.36),bib,.284,h-.077,z*.82)
    }
  }
  const neck=skull.finish()
  neck.position.x=.36
  if (hare) neck.position.y=.028
  trunk.add(neck)
  const brush=batch()
  if (hare || bear) brush.add(oval(.1,.115,.091),hare?bib:coat,-.055,0,0)
  else {
    brush.add(oval(.354,fox?.148:.106,fox?.14:.093).rotateZ(.54),coat,-.249,-.163,0)
    brush.add(oval(.197,.085,.083).rotateZ(.38),fox?bib:mane,-.524,-.301,0)
  }
  const tail=brush.finish()
  tail.position.set(-.59,.071,0)
  trunk.add(tail)
  const legs=[-1,1].flatMap(end=>[-1,1].map(side=>{
    const leg=batch()
    const bend=end<0?-.096:.036
    const radius=bear?.126:.069
    if (hare && end<0) {
      leg.add(oval(.279,.352,.158).rotateZ(.36),coat,.043,-.187,0)
      leg.limb([.16,-.342,0],[-.122,-.63,0],.129,.073,coat)
      leg.add(oval(.274,.081,.078),mane,.104,-.664,0)
    } else {
      leg.add(oval(bear?.18:.133,.24,radius*1.1),coat,0,-.168,0)
      leg.limb([0,-.23,0],[bend,-.494,0],radius*1.22,radius,coat)
      leg.limb([bend,-.494,0],[0,-.68,0],radius,radius*.72,fox?dark:mane)
      leg.add(oval(hare?.187:radius*1.36,.065,radius),bear?mane:dark,hare?.073:.043,-.67,0)
    }
    const joint=leg.finish()
    joint.position.set(end*.363,0,side*width*.74)
    trunk.add(joint)
    return {joint,side,end}
  }))
  trunk.scale.setScalar((bear?.91:hare?.25:fox?.4:.73)/.73)
  if (hare) {
    trunk.scale.x*=.79
    trunk.scale.z*=1.09
    trunk.scale.y*=.86
  }
  return {trunk,neck,legs,tail}
}
