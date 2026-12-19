import * as T from 'three'
import { armoury, type Arm, javelin, ravenbite } from './armoury.ts'

// Build once per pattern. Copies share the metalwork and carved haft.
const cache = new Map<Arm,T.Group>()
function surface(name:string, color:number, metalness:number, roughness:number) {
  const mat = new T.MeshStandardMaterial({color,metalness,roughness})
  mat.name = name
  return mat
}
const iron=surface('Forged iron',0x565962,.62,.45)
const black=surface('Blackened iron',0x282934,.54,.38)
const edge=surface('Honed steel',0xc0c4c1,.68,.29)
const silver=surface('Inlaid silver',0xdddac7,.48,.27)
const brass=surface('brass',0xcd9251,.53,.32)
const hide=surface('Bound leather',0x4c271e,.02,.87)
const ash=surface('ash',0x93552c,.03,.79)
const grain=surface('ash grain',0x643821,.03,.85)

function forge(id: Arm) {
  const root = new T.Group()
  const {tip,start,family}=armoury[id]
  const raven=id===ravenbite, dane=family==='twoHandedAxe', spear=family==='spear'
  const haft = raven ? grain : ash
  const steel = raven ? black : iron
  const trim = raven ? silver : brass
  const r = id===javelin ? .013 : dane ? .021 : .017
  const butt = spear ? (id===javelin ? -.82 : -.65) : -.165
  function add(g:T.BufferGeometry,m:T.Material,y=0,z=0,x=0) {
    const part=new T.Mesh(g,m)
    part.position.set(x,y,z)
    part.castShadow=true
    root.add(part)
  }
  function sleeve(a:number,b:number,radius:number,m:T.Material) {
    add(new T.CylinderGeometry(radius,radius,b-a,14),m,(a+b)/2)
  }
  const end=spear ? start-.055 : tip-.048
  sleeve(butt,end,r,haft)
  for (const y of [butt+.01,butt+.028,end-.025,end-.052]) sleeve(y,y+.007,r+.002,trim)
  sleeve(-.096,.104,r+.0015,hide)
  for(let i=0;i<14;i++)
    add(new T.TorusGeometry(r+.0014,.0012,5,14).rotateX(1.68),i%13?grain:trim,-.09+.014*i)
  if(spear){
    sleeve(butt,butt+.097,r+.002,steel)
    add(new T.CylinderGeometry(.011,r+.006,.148,14),steel,start-.062)
    // Four ground bevels meet in a raised, tapering central ridge.
    const width=id===javelin?.021:.037
    const points:number[]=[]
    for(const side of [-1,1])for(const face of [-1,1]){
      const a=[0,start-.042,0], b=[side*.011,start+.042,0]
      const c=[0,start+.036,width*face], d=[0,tip,0]
      points.push(...a,...b,...c,...b,...d,...c)
    }
    const head=new T.BufferGeometry()
    head.setAttribute('position',new T.Float32BufferAttribute(points,3))
    head.computeVertexNormals()
    const bright=edge.clone()
    bright.side=T.DoubleSide
    add(head,bright)
    if(id!==javelin){
      add(new T.CylinderGeometry(.008,.008,.224,10).rotateX(Math.PI/2),steel,start-.066)
      for(const s of [-1,1]) add(new T.SphereGeometry(.011,10,8),trim,start-.066,s*.108)
    }
  } else {
    const height=tip-start
    const width=dane?.23:raven?.184:.158
    function plate(outline:number[][],thickness:number,material:T.Material,x=0) {
      const path=new T.Shape(outline.map(([z,y])=>new T.Vector2(z!*width,start+y!*height)))
      const g=new T.ExtrudeGeometry(path,{depth:thickness,bevelEnabled:false})
      add(g.translate(0,0,-thickness/2).rotateY(Math.PI/2),material,0,0,x)
    }
    plate([[-.24,.43],[-.23,.81],[.19,.83],[.5,.89],[.94,1],[1,.65],[.95,.27],
      [.84,0],[.56,.09],[.55,.31],[.43,.45],[.26,.5],[.12,.43]],.026,steel)
    plate([[.84,0],[.95,.27],[1,.65],[.94,1],[.865,.98],[.916,.65],[.864,.28],[.77,.023]],.027,edge)
    sleeve(start+.4*height,start+.84*height,r+.01,steel)
    for(const side of [-1,1]){
      add(new T.SphereGeometry(.008,10,8),trim,start+.653*height,-.055,side*.013)
      if(raven) {
        // A hooked beak and three swept pinions in silver on both cheeks.
        plate([[.29,.68],[.43,.77],[.62,.69],[.80,.84],[.74,.65],[.84,.54],
          [.66,.56],[.79,.37],[.56,.51],[.45,.68],[.34,.62]],.0015,silver,side*.0137)
        add(new T.SphereGeometry(.0036,10,6),black,start+.712*height,-.081,side*.0146)
      }
    }
    root.userData.edgeOffset=-width*.91
  }
  root.userData.blade=[start,tip]
  return root
}

export function forged(id: Arm) {
  if (!cache.has(id)) cache.set(id,forge(id))
  return cache.get(id)!.clone()
}
