import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hall, hallBenches, hallSeats } from './hall-layout.ts'

// Everything rests on existing solid benches or the hearth. Leave both
// doorways, the aisles and the seated actors' envelopes clear.
export function hallFurnishings(material: T.Material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 })) {
  const parts: T.BufferGeometry[] = []
  function add(shape: T.BufferGeometry, dye: number) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const c = new T.Color(dye)
    const colors = new Float32Array(g.attributes.position!.count * 3)
    for (let i=0; i<colors.length; i+=3) c.toArray(colors,i)
    g.setAttribute('color', new T.BufferAttribute(colors,3))
    parts.push(g)
  }
  const iron = 0x393331
  // A soot-darkened pot hangs from a notched beam over the embers.
  for (const x of [-1.65,1.65]) {
    add(new T.CylinderGeometry(.048,.065,1.43,8).translate(x,.985,0),0x543a27)
    add(new T.CylinderGeometry(.072,.072,.13,8).translate(x,1.48,0),iron)
  }
  add(new T.CylinderGeometry(.055,.055,3.72,9).rotateZ(Math.PI/2).translate(0,1.57,0),0x62442c)
  add(new T.CylinderGeometry(.018,.018,.49,6).translate(-.38,1.315,0),iron)
  add(new T.TorusGeometry(.265,.016,5,18,Math.PI).translate(-.38,.82,0),iron)
  add(new T.LatheGeometry([[0,.49],[.17,.51],[.26,.6],[.27,.73],[.23,.82],[.25,.85],[.215,.85],[.20,.79],[0,.76]]
    .map(([r,y])=>new T.Vector2(r,y)),16).translate(-.38,0,0),iron)
  // Barley broth, a finger below the rim.
  add(new T.CircleGeometry(.206,18).rotateX(-Math.PI/2).translate(-.38,.785,0),0x6b4a25)
  for (let i=0;i<9;i++)
    add(new T.SphereGeometry(.018+.008*(i%3),6,4).scale(1,.5,1).translate(-.38+.15*Math.sin(i*2.4)*(.4+.07*i),.786,.15*Math.cos(i*2.4)*(.4+.07*i)),i%3 ? 0xa9803f : 0xa04f22)
  const dyes = [0x973f29,0x3d686b,0x987039,0x724534]
  let count = 0
  for (const bench of hallBenches) {
    const side = Math.sign(bench.z-hall.z)
    const z = bench.z-hall.z
    for (let x=bench.x-hall.x-bench.w/2+.94; x<bench.x-hall.x+bench.w/2-.76; x+=2.42) {
      if (Object.values(hallSeats).some(s=>Math.abs(s.x-hall.x-x)<1.28 && Math.sign(s.z-hall.z)===side)) continue
      const dye = dyes[count++ % dyes.length]!
      // Striped woven throws wrap down over the bench fronts.
      const lip = z-side*bench.d/2
      for (const [offset,width,color] of [[0,1.23,dye],[-.48,.055,0xd3aa6a],[.48,.055,0xd3aa6a],[-.39,.027,0xd3aa6a],[.39,.027,0xd3aa6a]] as const) {
        const lift = offset ? .004 : 0
        add(new T.BoxGeometry(width,.024,1.01).translate(x+offset,bench.h+.013+lift,lip+side*.49),color)
        add(new T.BoxGeometry(width,.21,.024).translate(x+offset,bench.h-.09,lip-side*(.012+lift)),color)
      }
      const y = bench.h+.026
      add(new T.CylinderGeometry(.17,.114,.08,12).translate(x-.18,y+.04,z),0xa97641)
      add(new T.CylinderGeometry(.147,.147,.006,12).translate(x-.18,y+.082,z),0x59341e)
      for (let i=0;i<3;i++)
        add(new T.SphereGeometry(.064,8,5).scale(1,.79,1).translate(x-.25+i*.07,y+.11,z+(i%2 ? .05 : -.04)),i===1 ? 0xa04a28 : 0xc29855)
      add(new T.CylinderGeometry(.077,.064,.17,10).translate(x+.21,y+.085,z-.13),0xbc8751)
      add(new T.CylinderGeometry(.064,.064,.004,10).translate(x+.21,y+.17,z-.13),0x432718)
    }
  }
  const mesh = new T.Mesh(mergeGeometries(parts), material)
  mesh.name = 'ravnhavn:hearth-and-benchware'
  mesh.layers.set(1)
  mesh.receiveShadow = true
  return mesh
}
