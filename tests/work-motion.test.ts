import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Group, Vector3, AnimationMixer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { plantedTime, workMotion, working, liftAt } from '../src/character/work-motion.ts'

async function actor(role:string) {
  const file = readFileSync('public/assets/characters/npc-'+role+'.glb')
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8',20,20+size))
  json.materials = json.materials.map(()=>({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  assert.ok(header.length <= size)
  file.fill(32,20,20+size)
  header.copy(file,20)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(file).buffer,'')
}

for (const [role,clip,scale] of [
  ['smith','Hammer',1.035],['shipwright','Hammer',.99],
  ['fisherman','Idle',.97],['farmer-woman','Kneel',.995],
] as const) test(role+' works on the shipped rig and releases the pose',async()=>{
  const {scene,animations}=await actor(role)
  const root=new Group()
  root.rotation.y=1.3
  root.scale.setScalar(scale)
  scene.rotation.y=Math.PI
  root.add(scene)
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find(a=>a.name===(clip==='Hammer'?'Idle':clip))!).play()
  const layer=workMotion(root,role)!
  const hand=root.getObjectByName('mixamorig'+(role==='farmer-woman'?'Left':'Right')+'Hand')!
  const tool=root.getObjectByName(role==='smith'?'forge-hammer':'oak-mallet')
  const sample={x:.95,z:-3.7,walking:false,hidden:false,seated:false,clipTime:0,clip}
  assert.ok(!working(role,{...sample,walking:true},false))
  assert.ok(!working(role,sample,true))
  let min=Infinity,max=-Infinity
  for(let i=0;i<150;i++){
    layer.restore()
    sample.clipTime=i/50
    mixer.setTime(clip!=='Idle' ? plantedTime(sample.clipTime) : sample.clipTime)
    root.updateMatrixWorld(true)
    const base=hand.quaternion.clone()
    layer.update(sample,.02,false)
    const p=tool ? tool.localToWorld(new Vector3(.285,.079,0)) : hand.getWorldPosition(new Vector3())
    if(i>15){
      if(tool && liftAt(sample.clipTime,role==='shipwright')===0) {
        const local=root.worldToLocal(p.clone())
        assert.ok(Math.abs(p.y-(role==='smith'?1.132:1.087))<.03)
        assert.ok(Math.abs(-local.z*scale-(role==='smith'?.83:.64))<(role==='smith'?.21:.05))
      }
      assert.ok(Number.isFinite(p.length()))
      const coordinate=role==="farmer-woman" ? root.worldToLocal(p.clone()).z : p.y
      min=Math.min(min,coordinate)
      max=Math.max(max,coordinate)
    }
    layer.restore()
    assert.ok(base.equals(hand.quaternion))
  }
  assert.ok(max-min>.07)
  if(clip==='Hammer') assert.ok(tool?.visible)
  layer.update(sample,.4,true)
  assert.ok(!tool?.visible)
})
