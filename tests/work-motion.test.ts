import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { Group, Vector3, AnimationMixer } from 'three'
import { workMotion, working } from '../src/character/work-motion.ts'
import { bodyOf } from './support/bodies.ts'

// Hammering has a test of its own (hammer-work.test.ts).
for (const [role,clip,scale] of [
  ['fisherman','Idle',.97],['farmer-woman','Kneel',.995],
] as const) test(role+' works on the shipped rig and releases the pose',async()=>{
  const {scene,animations}=await bodyOf('npc-'+role+'.glb')
  const root=new Group()
  root.rotation.y=1.3
  root.scale.setScalar(scale)
  scene.rotation.y=Math.PI
  root.add(scene)
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find(a=>a.name===clip)!).play()
  const layer=workMotion(root,role)!
  const hand=root.getObjectByName('mixamorig'+(role==='farmer-woman'?'Left':'Right')+'Hand')!
  const sample={x:.95,z:-3.7,walking:false,hidden:false,seated:false,clipTime:0,clip}
  assert.ok(!working(role,{...sample,walking:true},false))
  assert.ok(!working(role,sample,true))
  let min=Infinity,max=-Infinity
  for(let i=0;i<150;i++){
    layer.restore()
    sample.clipTime=i/50
    mixer.setTime(sample.clipTime)
    root.updateMatrixWorld(true)
    const base=hand.quaternion.clone()
    layer.update(sample,.02,false)
    const p=hand.getWorldPosition(new Vector3())
    if(i>15){
      assert.ok(Number.isFinite(p.length()))
      const coordinate=role==="farmer-woman" ? root.worldToLocal(p.clone()).z : p.y
      min=Math.min(min,coordinate)
      max=Math.max(max,coordinate)
    }
    layer.restore()
    assert.ok(base.equals(hand.quaternion))
  }
  assert.ok(max-min>.07)
})
