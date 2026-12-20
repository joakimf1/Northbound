import { harbourRails, mineRails } from './rails.ts'
import { stone } from './fjord-forms.ts'
import * as T from 'three'
import { edge, oak, slate, tar, type Yard } from './fjord-carpentry.ts'
import { iron, vik } from './hrafnfjord.ts'
import { windTime, windStrength } from './weather.ts'

function rope(b: Yard, x: number, z: number, base = 0) {
  for (let i = 0; i < 4; i++) {
    const coil = new T.TorusGeometry(.29 - i * .012, .025, 8, 32)
    b.part(coil.rotateX(Math.PI / 2).translate(x, base + .034 + .043 * i, z), 0xab8755)
  }
}

function tub(b: Yard, x: number, z: number, coal: boolean) {
  b.part(new T.CylinderGeometry(.4,.32,.49,24).translate(x,.245,z), oak)
  for (const y of [.1,.38]) {
    b.part(new T.CylinderGeometry(.33+y*.18,.33+y*.18,.045,24).translate(x,y,z), tar)
  }
  for (let i = 0; i < 9; i++) {
    const lump = stone(i).scale(.113,.107,.121)
    const a = i * 2.4, r = Math.sqrt(i) * .093
    b.part(lump.translate(x+r*Math.sin(a), .56-r*.32, z+r*Math.cos(a)),
      coal ? 0x2a2625 : 0xe5d9bb, 'rock')
  }
}

function fence(b: Yard, x: number, z: number, dx: number, dz: number, bays: number) {
  for (let i = 0; i <= bays; i++) {
    const px = x + dx*i, pz = z + dz*i
    b.beam([px,0,pz], [px,1.12+.06*Math.sin(i),pz], .073, oak)
    if (i) for (const y of [.39,.89]) b.beam([px-dx,y,pz-dz],[px,y,pz],.042)
  }
}

function landing(b: Yard) {
  // A stretched seine with floats, sinkers and coils beside the mender.
  b.origin(vik.x - 7.2, vik.y, vik.z + 1, Math.PI / 2)
  for (const x of [-1.75, 1.75]) b.beam([x,0,0],[x,2.24,0],.074)
  for (const y of [.42,2]) b.beam([-1.75,y,0],[1.75,y,0],.023,edge)
  for (let i = 0; i < 14; i++) {
    const x = -1.75 + i*.25
    b.beam([x,.42,0],[x+.25,2,0],.009)
    b.beam([x,2,0],[x+.25,.42,0],.009)
    if (i%2 === 0) {
      b.part(new T.SphereGeometry(.082,8,5).translate(x,2,0),edge)
      b.part(stone(i).scale(.066,.076,.07).translate(x,.42,0),slate,'rock')
    }
  }
  for (let j = 1; j < 9; j++) b.beam([-1.75,.42+j*.175,0],[1.75,.42+j*.175,0],.009)
  b.origin(vik.x, vik.y, vik.z)
  rope(b,-6.6,2.4)
  rope(b,3.2,2,.94)
  tub(b,3,-5,false)
  tub(b,3.6,-4.6,false)
  // A plank coop with a shingle roof, ramp and nesting hole.
  b.box(-2.65,.54,.24,1.4,1.18,1.25,oak)
  for (const s of [-1,1]) b.box(-2.65+s*.37,1.29,.24,.94,.13,1.59,tar,'wood',-s*.51)
  b.box(-1.94,.53,.24,.03,.54,.46,tar)
  b.box(-1.56,.14,.24,.84,.06,.46,edge,'wood',-.3)
  for (let i = 0; i < 4; i++) b.box(-1.84+.18*i,.27-.054*i,.24,.044,.05,.45,oak)
  // Two pairs of oars propped against the harbour store.
  for (const x of [8.7,9.1,10.9,11.3]) {
    b.beam([x,0,-4.05],[x+.25,2.86,-3.49],.036,edge)
    b.box(x+.03,.39,-4,.17,.72,.069,0xa34931,'wood',-.08)
  }
  for (const [x,z,dx,dz,bays] of harbourRails) fence(b,x,z,dx,dz,bays)
}

function pit(b: Yard) {
  b.origin(iron.x, iron.y, iron.z)
  // Open-sided saw shed. The outside edge leaves the cart lane clear.
  for (const x of [-6.3, -3.15]) {
    for (const z of [-12.6, -7.65]) {
      b.beam([x,0,z], [x,2.86,z], .108, oak)
      b.beam([x,1.95,z],[x,2.79,z+(z < -10 ? .72 : -.72)],.07)
    }
    b.beam([x,2.83,-13],[x,2.83,-7.2],.15,oak)
  }
  for (const side of [-1,1]) {
    for (let i=0;i<18;i++) {
      b.box(-4.725+side*.99,3.17,-12.93+i*.333,2.22,.153,.325,i%3?tar:0x594431,'wood',-side*.36)
    }
    b.beam([-4.725,3.62,-13.21],[-4.725+side*2,2.84,-13.21],.1,edge)
  }
  b.beam([-4.725,3.6,-13.24],[-4.725,3.6,-6.95],.13)
  // A waist-high working face under the smith's hammer.
  b.part(new T.CylinderGeometry(.31,.4,.74,24).translate(-4.3,.37,-.75),oak)
  b.box(-4.3,.8,-.75,.42,.14,.38,tar,'rock')
  b.box(-4.3,.96,-.75,.25,.26,.3,slate,'rock')
  b.box(-4.3,1.1,-.75,.8,.11,.33,0x383535,'rock')
  b.box(-4.16,1.18,-.75,.1,.045,.42,0xff9132,'glow')
  tub(b,-6.8,-1.7,true)
  tub(b,-7.25,-2.35,true)
  // Split ore and a stack of short billets under the mine approach.
  for (let i = 0; i < 3; i++) {
    for (const side of [-1,1]) {
      b.box(-3,.17+.25*i,10.3+side*.56,2.18,.23,.08,oak)
      b.box(-3+side*1.06,.17+.25*i,10.3,.08,.23,1.19,oak)
    }
  }
  for (let i = 0; i < 32; i++) {
    const lump = stone(i).scale(.15,.13+.03*Math.cos(i),.153)
    b.part(lump.translate(-3.85+i%8*.243,.8+.09*Math.sin(i),9.91+.24*Math.floor(i/8)),
      i%3 ? 0x70422b : slate,'rock')
  }
  for (let i = 0; i < 4; i++) tub(b, -7.3+i*.76, 5.6, true)
  b.pile(-9.6,6.5)
  for (const [x,z,dx,dz,bays] of mineRails) fence(b,x,z,dx,dz,bays)
  b.box(9.6,.29,7.4,.82,.54,2.15,oak)
  b.box(9.6,.57,7.4,.68,.025,2,0x486062,'rock')
}

export function yards(b: Yard, coast: boolean, fabric: T.Material) {
  if (coast) landing(b)
  else pit(b)
  const town = coast ? vik : iron
  // Dye strips on a line across the far end of the common.
  b.origin(town.x, town.y, town.z)
  const z = coast ? 8 : -4
  const x = coast ? 3.4 : 5
  for (const side of [-1,1]) {
    const post = x + 2.2*side
    b.beam([post,0,z],[post,3.44,z],.063,oak)
    b.box(post,3.47,z,.19,.19,.19,edge)
  }
  b.beam([x-2.2,3.1,z],[x+2.2,3.1,z],.019)
  const cloth = new T.PlaneGeometry(1,1,12,12)
  const strips = []
  for (let i = -2; i <= 2; i++) {
    const g = cloth.clone().scale(.63,.94+i*.08,1)
    const colour = new T.Color(i%2 ? 0xdac39a : coast ? 0xa64b34 : 0x476b67)
    const data = new Float32Array(g.attributes.position!.count*3)
    for(let j=0;j<data.length;j+=3) colour.toArray(data,j)
    g.setAttribute('color',new T.BufferAttribute(data,3))
    const strip = new T.Mesh(g, fabric)
    strip.position.set(town.x+x+i*.86,town.y+3.09-(.94+i*.08)/2,town.z+z)
    strips.push(strip)
  }
  return strips
}

export function flutter(strips: T.Mesh[]) {
  for (let i=0; i<strips.length; i++) {
    const g = strips[i]!.geometry
    const p = g.attributes.position!
    for (let j=0; j<p.count; j++) {
      const drop = 1-g.attributes.uv!.getY(j)
      const wave = Math.sin(windTime.value*2+i+drop*3+p.getX(j)*5)
      p.setZ(j,drop*(.09+windStrength.value*.14)*(.75+wave))
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}
