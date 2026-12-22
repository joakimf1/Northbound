import { rigCloth } from './cloth-motion.ts'
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial,
  SkinnedMesh, Uint16BufferAttribute, MathUtils,
} from 'three'

export const cloaks = { Fur: 0, Leather: 0x563324, Scout: 0x204638, Voyager: 0x233851, Herald: 0x7c2427 }
/** The one in the bag goes over whichever he has chosen. */
export const wool = 0x4a3b2c
export type Cloak = keyof typeof cloaks | 'Wool'
export const cloakColour = (style: Cloak) => (style === 'Wool' ? wool : cloaks[style])

// The fur and tunic share one connected surface. Relax its spiky shoulder
// vertices across UV seams while preserving the neckline, sleeves and clasp.
export function shoulderShape(mesh: SkinnedMesh) {
  const pos = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index
  if (!index) return
  const welded = new Map<string, number>()
  const ids: number[] = []
  const adjacent = new Map<number, Set<number>>()
  const points = new Map<number, number[]>()
  const mask = new Float32Array(pos.count)
  const smooth = MathUtils.smoothstep
  for (let i=0; i<pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const side = Math.abs(x)
    if (y < 1.07 || y > 1.56) continue
    const back = 1-smooth(z,-.09,.04)
    const edge = 1.29 - back*.22 + side*side*1.2
    const front = smooth(side,.095,.15) * smooth(y,1.27,1.36)
    mask[i] = Math.max(front,back,smooth(side,.18,.25)) * smooth(y,edge-.04,edge+.035) *
      (1-smooth(y,1.535,1.56)) * (1-smooth(side,.31,.36))
    const key = [x,y,z].map(v=>v.toFixed(5)).join('/')
    const id = welded.get(key) ?? i
    welded.set(key,id)
    ids[i] = id
    if (id === i) {
      points.set(i,[x,y,z])
      adjacent.set(i,new Set())
    }
  }
  mesh.geometry.setAttribute('yoke', new Float32BufferAttribute(mask,1))
  for (let i=0; i<index.count; i+=3) {
    for (let j=0; j<3; j++) {
      const a = ids[index.getX(i+j)], b = ids[index.getX(i+(j+1)%3)]
      if (a !== undefined && b !== undefined) {
        adjacent.get(a)!.add(b)
        adjacent.get(b)!.add(a)
      }
    }
  }
  for (let pass=0; pass<14; pass++) {
    const next = new Map<number, number[]>()
    for (const [id, neighbours] of adjacent) {
      if (!neighbours.size || !mask[id]) continue
      const mean = [0,0,0]
      for (const other of neighbours) {
        const p = points.get(other)!
        for (let k=0;k<3;k++) mean[k] = mean[k]! + p[k]! / neighbours.size
      }
      next.set(id,points.get(id)!.map((v,k)=>v+(mean[k]!-v)*mask[id]!*.72))
    }
    next.forEach((p,id)=>points.set(id,p))
  }
  return (i: number) => points.get(ids[i]!)
}

// A pleated back panel in the traveller's bind frame, weighted to the spine
// and hips. The lower panel stays independent of the two swinging legs.
export function drape(mesh: SkinnedMesh, style: Cloak, breadth: number) {
  const bones = ['Spine2','Spine1','Spine','Hips'].map(name =>
    mesh.skeleton.bones.findIndex(b => b.name.endsWith(name)))
  if (bones.includes(-1)) return
  const scout = style === 'Scout', herald = style === 'Herald'
  const positions: number[] = [], colours: number[] = [], indices: number[] = []
  const weights: number[] = [], joints: number[] = []
  const base = new Color(cloakColour(style))
  const trim = new Color(scout ? 0xb59a66 : herald ? 0xe3b963 : style === 'Wool' ? 0xa58d66 : 0xccad70)
  const cols = 64, rows = 64
  for (let j=0;j<=rows;j++) {
    const t = j/rows
    for (let i=0;i<=cols;i++) {
      const u = i/cols*2-1, a = Math.abs(u)
      const pleat = Math.cos(u*15 + .5*Math.sin(t*5))
      const end = scout ? .96 + u*.175 + a*.07 : herald ? .59 + .22*(1-a) : .485 + a*a*.13
      const y = (1.485-.066*a*a)*(1-t) + end*t
      const width = (.246 + .048*t + .036*Math.sin(t*Math.PI))*(1+breadth*.38)
      const x = u*width + (scout ? -.043*t : 0)
      const z = -.204 + .079*a*a*(1-t) - .056*t*t - .021*pleat*(.25+t)
        - breadth*.15 + .075*Math.exp(-t*26)
      positions.push(x,y,z)
      const border = Math.min(i,cols-i,rows-j)
      const diamond = Math.abs((i%8)-4) + Math.abs(rows-j-5) === 3
      const gold = border===1 || (border>=2 && diamond && !scout) || (herald && border===3)
      const shade = (.88+.12*pleat) * (.94+.06*Math.sin(47*i+31*j))
      colours.push(...(gold ? trim : base).clone().multiplyScalar(shade).toArray())
      const joint = MathUtils.clamp((1.39-y)/.155,0,3)
      const k = Math.min(2,Math.floor(joint))
      joints.push(bones[k]!,bones[k+1]!,0,0)
      weights.push(1-(joint-k),joint-k,0,0)
      const v = j*(cols+1)+i
      if (i && j) indices.push(v-cols-2,v-cols-1,v,v-cols-2,v,v-1)
    }
  }
  const geo = new BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new Float32BufferAttribute(colours,3))
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4))
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  geo.computeVertexNormals()
  const panel = new SkinnedMesh(geo,new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.94}))
  panel.bind(mesh.skeleton,mesh.bindMatrix)
  panel.castShadow = panel.receiveShadow = true
  panel.name = 'traveller:cloak'
  rigCloth(panel, rows, cols)
  mesh.add(panel)
  return panel
}
