import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { setWorldRotation } from './foot-ik.ts'
import type { Bench } from './benches.ts'
import { fists } from './fist.ts'
import { hammerWork } from './hammer-work.ts'
import type { AgentSample } from '../npc/agent.ts'

type Sample = Pick<AgentSample,'walking'|'hidden'|'seated'|'clip'|'clipTime'|'x'|'z'>

export function working(role: string, s: Sample, talking: boolean) {
  if (talking || s.walking || s.hidden || s.seated) return false
  if (role === 'fisherman') return s.clip === 'Idle' && Math.hypot(s.x-.95,s.z+3.7)<.3
  if (role === 'farmer-woman') return s.clip === 'Kneel'
  return (role === 'smith' || role === 'shipwright') && s.clip === 'Hammer'
}

// The source hammer clip translates the shoulders out of reach of the
// workpiece. Sample the planted part of Idle under the procedural stroke.
export function plantedTime(seconds: number) {
  return .2 + .14*Math.cos(seconds*4.5)
}

// Work in actor space after the clip mixer. Restore the original arm pose
// before the next mixer pass, even when a track has constant keys.
// Smiths and carpenters have their own (hammer-work.ts); `bench` is where
// they strike, when it is not at Ravnhavn's forge or boatyard.
export function workMotion(root: Object3D, role: string, bench?: Bench) {
  if (role === 'smith' || role === 'shipwright') {
    const work = hammerWork(root, role, bench)
    return {
      restore: work.restore,
      update: (s: Sample, dt: number, talking: boolean) => work.update(working(role, s, talking), s.clipTime, dt),
    }
  }
  const fishing = role === 'fisherman'
  if (!fishing && role !== 'farmer-woman') return
  const arms = (fishing ? ['Left','Right'] : ['Left']).flatMap(side=>{
    const joint = (name:string)=>root.getObjectByName('mixamorig'+side+name)
    const upper=joint('Arm'), lower=joint('ForeArm'), hand=joint('Hand')
    if (!upper || !lower || !hand) return []
    return [{upper,lower,hand,sign:side==='Left' ? -1 : 1}]
  })
  // Closed round the line, once he takes it up (the outfit is on by then).
  let hands: ReturnType<typeof fists> | undefined
  const line = fishing && arms.length === 2 ? new Line(
    new BufferGeometry().setAttribute('position',new Float32BufferAttribute(new Float32Array(12),3)),
    new LineBasicMaterial({color:0xc2a372}),
  ) : undefined
  if (line) {
    line.name = 'hand-line'
    line.layers.set(1)
    line.visible=false
    root.add(line)
  }
  const joints=arms.flatMap(a=>[a.upper,a.lower,a.hand])
  const saved=joints.map(()=>new Quaternion())
  const pos=new Vector3(), goal=new Vector3(), hint=new Vector3()
  const basis=new Quaternion(), old=new Quaternion()
  // Solve the elbow from the wrist target and a downward, outward pole.
  // This keeps the elbow on the same side through a straight-arm key.
  const a=new Vector3(), b=new Vector3(), c=new Vector3(), direction=new Vector3()
  const elbow=new Vector3(), from=new Vector3(), to=new Vector3()
  const turn=new Quaternion(), current=new Quaternion()
  function pointBone(bone:Object3D, start:Vector3, end:Vector3, target:Vector3) {
    from.subVectors(end,start).normalize()
    to.subVectors(target,start).normalize()
    bone.getWorldQuaternion(current)
    setWorldRotation(bone,turn.setFromUnitVectors(from,to).multiply(current))
  }
  function reach(upper:Object3D,lower:Object3D,hand:Object3D) {
    upper.getWorldPosition(a)
    lower.getWorldPosition(b)
    hand.getWorldPosition(c)
    const u=a.distanceTo(b), v=b.distanceTo(c)
    direction.subVectors(goal,a)
    const d=MathUtils.clamp(direction.length(),Math.abs(u-v)+.001,u+v-.001)
    direction.normalize()
    const along=(u*u-v*v+d*d)/(2*d)
    hint.addScaledVector(direction,-hint.dot(direction)).normalize()
    elbow.copy(a).addScaledVector(direction,along)
      .addScaledVector(hint,Math.sqrt(Math.max(0,u*u-along*along)))
    pointBone(upper,a,b,elbow)
    lower.getWorldPosition(b)
    hand.getWorldPosition(c)
    pointBone(lower,b,c,goal)
  }
  let weight=0, time=0, applied=false
  return {
    restore(){
      if (applied) joints.forEach((j,i)=>j.quaternion.copy(saved[i]!))
      applied=false
    },
    update(s:Sample,dt:number,talking:boolean){
      const active=working(role,s,talking)
      weight=MathUtils.clamp(weight+(active ? dt : -dt)/.28,0,1)
      if (active) time=s.clipTime
      if (line) line.visible=weight>.55
      if (fishing && active) hands ??= fists(root,{Right:.015,Left:.015})
      hands?.closed(weight>.55)
      if (!weight) return
      const blend=MathUtils.smoothstep(weight,0,1)
      joints.forEach((j,i)=>saved[i]!.copy(j.quaternion))
      applied=true
      root.getWorldQuaternion(basis)
      for(const {upper,lower,hand,sign} of arms){
        hand.getWorldPosition(pos)
        hand.getWorldQuaternion(old)
        if(fishing){
          // Alternate hands while hauling in line over the pier edge.
          const pull=.5+.5*sign*Math.sin(time*3.2)
          goal.set(sign*.145,1.02+.27*pull,-.51+.26*pull)
        } else {
          // Sigrid keeps the basket on her right. Rake with her free hand.
          const t=time*3.5
          goal.set(-.22+.09*Math.sin(t),.29+.18*Math.max(0,Math.cos(t)),-.41-.15*Math.sin(t))
        }
        root.localToWorld(goal)
        goal.lerp(pos,1-blend)
        hint.set(sign*.56,-1,.38).applyQuaternion(basis)
        reach(upper,lower,hand)
        if(fishing){
          // Pulling: the hand goes on straight from the forearm.
          lower.getWorldPosition(from)
          to.copy(hand.getWorldPosition(pos)).sub(from).normalize()
          from.set(0,1,0).applyQuaternion(old)
          old.slerp(turn.setFromUnitVectors(from,to).multiply(old),blend)
        }
        setWorldRotation(hand,old)
      }
      if (line?.visible) {
        const points=line.geometry.attributes.position!
        for (const {hand,sign} of arms) {
          const hold=hands?.holds[sign<0 ? 'Left' : 'Right']
          if (hold) pos.copy(hold.centre)
          else pos.set(0,.09,0)
          pos.divideScalar(hand.getWorldScale(hint).x)
          root.worldToLocal(hand.localToWorld(pos))
          points.setXYZ(sign<0 ? 0 : 1,pos.x,pos.y,pos.z)
        }
        points.setXYZ(2,.16,.54,-.84)
        points.setXYZ(3,.19,-1.1,-1.2)
        points.needsUpdate=true
        line.geometry.computeBoundingSphere()
      }
    },
  }
}
