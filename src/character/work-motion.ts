import { BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, BoxGeometry, CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Object3D } from 'three'
import { residentGrip } from './resident-grip.ts'
import { SkinnedMesh } from 'three'
import { setWorldRotation } from './foot-ik.ts'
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

// A long recovery, a quick downstroke and a short pause on the workpiece.
export function liftAt(seconds: number, ship: boolean) {
  const t = (seconds / (ship ? .83 : 1.19)) % 1
  return MathUtils.smoothstep(t,.08,.68)*(1-MathUtils.smoothstep(t,.68,.96))
}

function makeTool(ship: boolean) {
  const tool = new Group()
  tool.name = ship ? 'oak-mallet' : 'forge-hammer'
  const wood = new MeshStandardMaterial({color:0x9b6336,roughness:.82})
  const handle = new Mesh(new CylinderGeometry(.018,.021,.41,9),wood)
  handle.rotation.z = -Math.PI/2
  handle.position.x = .115
  const head = new Mesh(ship ? new CylinderGeometry(.07,.07,.164,10) :
    new BoxGeometry(.09,.158,.082), ship ? wood :
    new MeshStandardMaterial({color:0x514d47,metalness:.52,roughness:.61}))
  head.position.x = .285
  tool.add(handle,head)
  tool.visible = false
  return tool
}

// Work in actor space after the clip mixer. Restore the original arm pose
// before the next mixer pass, even when a track has constant keys.
export function workMotion(root: Object3D, role: string) {
  const ship = role === 'shipwright', striking = ship || role === 'smith'
  const fishing = role === 'fisherman'
  if (!striking && !fishing && role !== 'farmer-woman') return
  const arms = (fishing ? ['Left','Right'] : [striking ? 'Right' : 'Left']).flatMap(side=>{
    const joint = (name:string)=>root.getObjectByName('mixamorig'+side+name)
    const upper=joint('Arm'), lower=joint('ForeArm'), hand=joint('Hand')
    if (!upper || !lower || !hand) return []
    const tool = striking ? makeTool(ship) : undefined
    if (tool) hand.add(tool)
    return [{upper,lower,hand,tool,sign:side==='Left' ? -1 : 1}]
  })
  // The style pass installs the per-resident geometry before the first
  // update. Keep its open hand for dialogue and switch only while holding.
  const skin = striking ? root.getObjectByProperty('isSkinnedMesh',true) : undefined
  let gripShape: (()=>void) | undefined
  function prepareGrip(mesh: SkinnedMesh) {
    const open = mesh.geometry
    residentGrip(root,false)
    const closed = mesh.geometry
    return () => { mesh.geometry = weight>.45 ? closed : open }
  }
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
  const rot=new Quaternion(), basis=new Quaternion(), old=new Quaternion()
  const right=new Vector3(1,0,0)
  // Local X runs along the shaft. Local Y follows the palm.
  const grip=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.PI/2)
    .multiply(new Quaternion().setFromAxisAngle(right,Math.PI))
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
      if (active && !gripShape && skin instanceof SkinnedMesh) gripShape=prepareGrip(skin)
      gripShape?.()
      if (line) line.visible=weight>.55
      if (!weight) {
        for(const {tool} of arms) if(tool) tool.visible=false
        return
      }
      const blend=MathUtils.smoothstep(weight,0,1)
      joints.forEach((j,i)=>saved[i]!.copy(j.quaternion))
      applied=true
      root.getWorldQuaternion(basis)
      for(const {upper,lower,hand,tool,sign} of arms){
        hand.getWorldPosition(pos)
        hand.getWorldQuaternion(old)
        if(tool){
          const lift=liftAt(time,ship)
          const unit=1/hand.getWorldScale(hint).x
          tool.position.set(0,.102,-.035).multiplyScalar(unit)
          tool.scale.setScalar(unit)
          tool.visible=weight>.45
          rot.setFromAxisAngle(right,lift*(ship ? .72 : 1.03)).multiply(grip)
          goal.set(ship ? .002 : .14, (ship ? 1.29 : 1.27)+lift*(ship ? .22 : .36),
            -(ship ? .36 : .465)+lift*.22)
        } else if(fishing){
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
        setWorldRotation(hand,tool ? old.slerp(rot.premultiply(basis),blend) : old)
      }
      if (line?.visible) {
        const points=line.geometry.attributes.position!
        for (const {hand,sign} of arms) {
          pos.set(0,.09/hand.getWorldScale(hint).x,0)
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
