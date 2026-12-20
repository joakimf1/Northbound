import { Euler, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation, solveTwoBone } from './foot-ik.ts'
import type { Strike } from './strike.ts'

type Arm = {arm:Object3D; fore:Object3D; hand:Object3D}
const smooth = MathUtils.smoothstep

// Solve a single rigid haft, then both wrists. The distance between the
// grips shrinks as the upper hand slides down the axe on the downswing.
export function haftPose(arms:Arm[]) {
  const centre=new Vector3(), axis=new Vector3(), delta=new Vector3()
  const frame=new Quaternion(), angles=new Euler()
  const reach=arms.map(({arm,fore,hand},i)=>({
    arm,fore,hand, shoulder:new Vector3(), offset:new Vector3(), wrist:new Vector3(),
    palm:new Quaternion().setFromEuler(new Euler(0,i ? -1.15 : Math.PI/2,i ? Math.PI/2 : -Math.PI/2,'YXZ')),
    rotation:new Quaternion(), pole:new Vector3(), radius:0,
  }))
  return (basis:Quaternion, spear:boolean, strike:Strike|undefined, guard:number, ready:number)=>{
    const t=strike?.playing && strike.kind!=='kick' ? strike.time : 0
    const heavy=strike?.kind==='heavy'
    const second=!!strike?.followUp
    const load=smooth(t,.15,.56)
    const cut=smooth(t,.56,1.2)
    const active=load*(1-smooth(t,1.2,1.88))
    const drive=Math.sin(cut*Math.PI)*active
    const counter=strike?.kind==='counter'
    const sweep=second && !heavy
    const height=spear ? (heavy ? .24-.39*cut : second ? .13 : -.1) : sweep ? .09-.15*cut : heavy ? .44-.91*cut : .28-.64*cut
    const raise=guard*(1-active)
    const pitch=spear ? MathUtils.lerp(-.92,-1.52-(second?.19:0),active)
      : MathUtils.lerp(-.56,sweep ? -1.5 : .32-2.64*cut,active)
    const yaw=spear ? .5-(counter ? .7 : .48)*active :
      .44+(counter ? (.48-cut)*2.1-.44 : sweep ? (cut-.5)*2.65-.44 : -.4)*active
    const roll=-(.43+.42*raise)*(1-active*.68)
    frame.setFromEuler(angles.set(pitch,yaw,roll,'YXZ')).premultiply(basis)
    axis.set(0,1,0).applyQuaternion(frame)
    const space=spear ? .42-.14*drive : .4-.19*drive
    for(const grip of reach){
      grip.arm.getWorldPosition(grip.shoulder)
      if (!grip.radius) {
        grip.fore.getWorldPosition(delta)
        grip.radius=delta.distanceTo(grip.shoulder)+delta.distanceTo(grip.hand.getWorldPosition(centre))-.005
      }
    }
    centre.copy(reach[0]!.shoulder).lerp(reach[1]!.shoulder,.5)
    centre.add(delta.set(.06+.1*active-.12*drive,
      MathUtils.lerp(-.34+.08*ready,height,active)+.29*raise,
      -.32-.08*ready-.21*drive-.07*raise+.12*active).applyQuaternion(basis))
    reach.forEach((grip,i)=>{
      grip.rotation.copy(frame).multiply(grip.palm)
      grip.offset.set(0,-.102,.035).applyQuaternion(grip.rotation)
        .addScaledVector(axis,(i-.5)*space)
    })
    // Project the midpoint into both arms' reach, preserving grip spacing.
    for(let pass=0;pass<5;pass++) for(const g of reach) {
      delta.copy(centre).add(g.offset).sub(g.shoulder)
      const d=delta.length()
      if(d>g.radius) centre.addScaledVector(delta,g.radius/d-1)
    }
    reach.forEach((g,i)=>{
      g.wrist.copy(centre).add(g.offset)
      g.pole.set(i?-1:1,0,0).applyQuaternion(basis)
      solveTwoBone(g.arm,g.fore,g.hand,g.wrist,g.pole)
      setWorldRotation(g.hand,g.rotation)
    })
  }
}
