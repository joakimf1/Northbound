import { Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, SkinnedMesh, Vector3, Vector4, type Object3D } from 'three'
import { Models } from '../assets/models.ts'
import { solveTwoBone } from './foot-ik.ts'
import { residentGrip } from './resident-grip.ts'
import { expression } from './expression.ts'

// Measured eye midpoint, height, half separation and complexion per packed
// model, followed by hair tint and stature.
const profiles = {
  chieftain: [-.001,1.782,.030,1,0xadaba2,1],
  'wise-woman': [-.002,1.488,.031,.95,0xe2d9cc,1],
  guard: [-.001,1.669,.034,1,0x573323,1.015],
  smith: [0,1.674,.033,1.2,0x31251f,1.035],
  shipwright: [0,1.618,.031,1.15,0x964824,.99],
  fisherman: [0,1.600,.032,1.15,0xb0a795,.97],
  merchant: [-.001,1.701,.034,1.1,0x797067,1],
  'farmer-woman': [.003,1.515,.030,.78,0x78451d,.995],
  hunter: [0,1.738,.033,.87,0x4a3827,1.018],
  labourer: [-.001,1.598,.032,.65,0x2b231e,.975],
} as const

// The one garment that changes colour on workers who share a model, found by
// its own cloth: share of red, green and blue, how far a thread may stray from
// it, darkest and lightest thread, and the heights it is worn between.
const garments: Record<Role, readonly [number, number, number, number, number, number, number, number]> = {
  chieftain: [.84,.09,.07,.16,.012,.09,.35,.92],
  'wise-woman': [.17,.26,.56,.17,.008,.09,.05,.86],
  guard: [.40,.34,.26,.05,.08,.3,.28,.86],
  smith: [.57,.29,.14,.06,.034,.13,.42,.88],
  shipwright: [.45,.32,.23,.05,.22,.7,.33,.96],
  fisherman: [.44,.32,.24,.055,.028,.088,.42,.88],
  merchant: [.32,.46,.22,.09,.012,.09,.33,.85],
  'farmer-woman': [.39,.37,.23,.045,.04,.24,.42,.97],
  hunter: [.40,.37,.23,.05,.028,.12,.42,.93],
  labourer: [.52,.30,.18,.06,.028,.13,.42,.88],
}

type Role = keyof typeof profiles
const goods = new Models(new Map([['goods', {
  url: '/assets/items/village-goods.glb', metersPerUnit: 1,
  attribution: 'Northbound, tools/village_goods.py',
}]]))

function dress(actor: Object3D, role: Role, index: number, cloth?: number) {
  const skin = actor.getObjectByProperty('isSkinnedMesh', true)
  if (!(skin instanceof SkinnedMesh) || !(skin.material instanceof MeshStandardMaterial)) return
  const [x,y,gap,tone,hair,scale] = profiles[role]
  actor.updateMatrixWorld(true)
  // Decode the quantized bind pose once, before the village starts walking.
  const geometry = skin.geometry.clone()
  skin.geometry = geometry
  const position = geometry.getAttribute('position')
  const rest = new Float32BufferAttribute(new Float32Array(position.count*3),3)
  const point = new Vector3()
  let height = 0
  for (let i=0;i<position.count;i++) {
    skin.getVertexPosition(i,point).applyMatrix4(skin.matrixWorld)
    rest.setXYZ(i,-point.x,point.y,-point.z)
    height = Math.max(height,point.y)
  }
  geometry.setAttribute('costume',rest)
  geometry.computeBoundingBox()
  const units = geometry.boundingBox!.getSize(point).y / height
  const face = expression(new Vector4(x,y,gap,tone), index * 1.73, units)
  const mat = skin.material.clone()
  skin.material = mat
  // The dye is written into the program, so each trade needs its own.
  mat.customProgramCacheKey = () => 'resident:' + (cloth === undefined ? 'own' : role)
  mat.onBeforeCompile = shader => {
    shader.uniforms.strand = { value: new Color(hair) }
    let dyed = ''
    if (cloth !== undefined) {
      const [r,g,b,stray,dark,light,low,high] = garments[role]
      const dye = new Color(cloth)
      // Halfway between the new dye and the cloth's own depth of colour.
      const strength = Math.sqrt(Math.sqrt(dark*light) / dye.clone().multiply(new Color(.25,.65,.1)).toArray().reduce((a,v)=>a+v))
      shader.uniforms.dye = { value: dye.multiplyScalar(.8 * strength) }
      dyed = `
        vec3 thread = c/max(.0001,c.r+c.g+c.b);
        float cloth = 1.-smoothstep(${stray.toFixed(3)},${(stray*1.6).toFixed(3)},length(thread-vec3(${r},${g},${b})));
        cloth *= smoothstep(${(dark*.5).toFixed(4)},${dark.toFixed(4)},lightness)*(1.-smoothstep(${light.toFixed(3)},${(light*1.3).toFixed(3)},lightness));
        cloth *= step(${low.toFixed(2)},h)*step(h,${high.toFixed(2)});
        diffuseColor.rgb = mix(c,dye*lightness*${(1/Math.sqrt(dark*light)).toFixed(2)},.8*cloth);`
    }
    shader.vertexShader = 'attribute vec3 costume; varying vec3 bodyPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbodyPoint = costume;')
    shader.fragmentShader = 'uniform vec3 dye, strand; varying vec3 bodyPoint;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 c = diffuseColor.rgb;
        float lightness = dot(c, vec3(.25,.65,.1));
        float h = bodyPoint.y / eyeLine.y;
        float skinTone = smoothstep(.12,.31,c.r) * smoothstep(.035,.16,c.r-c.g);${dyed}
        float beard = smoothstep(.012,.04,-facePoint.y)*(1.-smoothstep(.10,.15,-facePoint.y));
        float hairMask = max(smoothstep(.026,.052,facePoint.y),beard);
        hairMask *= 1.-smoothstep(.062,.095,abs(facePoint.x));
        hairMask *= (1.-skinTone)*(1.-smoothstep(.16,.37,lightness));
        diffuseColor.rgb = mix(diffuseColor.rgb,strand*min(1.8,lightness/.08),.44*hairMask);
      `)
    face.shader(shader, 'costume')
  }
  actor.scale.setScalar(scale)
  return face
}

function attach(actor: Object3D, role: Role, source: Object3D) {
  if (role === 'farmer-woman') {
    // Keep the existing carrier and its walking/kneeling visibility rules.
    const carrier = actor.children.find(c => c.children.some(n => n instanceof Mesh && n.geometry?.type === 'TorusGeometry'))
    const basket = source.getObjectByName('willow-basket')
    const hand = actor.getObjectByName('mixamorigRightHand')
    const skin = actor.getObjectByProperty('isSkinnedMesh', true)
    if (!carrier || !basket || !hand || !(skin instanceof SkinnedMesh)) return
    const open = skin.geometry
    residentGrip(actor, false)
    const closed = skin.geometry
    carrier.clear()
    const load = basket.clone()
    load.traverse(child => { child.castShadow = child.receiveShadow = true })
    carrier.add(load)
    // The old carrier is centred at the wrist. Move the handle into the
    // curled palm while letting the basket hang upright as the arm swings.
    const scale = hand.getWorldScale(new Vector3()).x
    const upper = actor.getObjectByName('mixamorigRightArm')
    const lower = actor.getObjectByName('mixamorigRightForeArm')
    const wrist = new Vector3(), axis = new Vector3(), axisUp = new Vector3(0, 1, 0)
    const grip = new Vector3(0, .102, -.035).divideScalar(scale)
    return () => {
      skin.geometry = carrier.visible ? closed : open
      if (!carrier.visible || !actor.visible) return
      // Leave room for the rim alongside the skirt and lift the load clear
      // of the ground when kneeling. Keep the clip's fore/aft arm swing.
      if (upper && lower) {
        const target = load.position.copy(grip)
        actor.worldToLocal(hand.localToWorld(target))
        const dx = Math.max(0, .33 - target.x)
        const dy = Math.max(0, .26 - target.y)
        if (dx || dy) {
          hand.getWorldPosition(wrist)
          actor.worldToLocal(wrist)
          wrist.x += dx
          wrist.y += dy
          actor.localToWorld(wrist)
          axis.set(1, 0, 0).transformDirection(actor.matrixWorld)
          solveTwoBone(upper, lower, hand, wrist, axis)
        }
      }
      // Align the handle across the palm without tipping the basket.
      axis.set(1, 0, 0).transformDirection(hand.matrixWorld)
      axis.applyAxisAngle(axisUp, -actor.rotation.y)
      load.rotation.y = Math.atan2(-axis.z, axis.x)
      load.position.copy(grip)
      hand.localToWorld(load.position)
      carrier.worldToLocal(load.position)
    }
  }
  const coil = role === 'fisherman' || role === 'shipwright'
  if (!coil && role !== 'labourer' && role !== 'guard' && role !== 'smith') return
  const hips = actor.getObjectByName('mixamorigHips')
  const asset = source.getObjectByName(coil ? 'coil' : 'belt-purse')
  if (!hips || !asset) return
  const accessory = asset.clone()
  accessory.traverse(child => { child.castShadow = child.receiveShadow = true })
  hips.getWorldScale(accessory.scale)
  accessory.scale.setScalar(1 / accessory.scale.x)
  const unit = accessory.scale.x
  accessory.position.set(.164, role === 'labourer' ? .055 : .2, .105).multiplyScalar(unit)
  accessory.rotation.y = .81
  hips.add(accessory)
}

export function styleVillage(group: Object3D) {
  const actors = group.children.flatMap((actor,index) => {
    const role = actor.name.split('/').at(-1) as Role
    if (!Object.hasOwn(profiles,role)) return []
    return [{actor, role, face: dress(actor,role,index)}]
  })
  let followBasket: (() => void) | undefined
  const ready = goods.instantiate('goods').then(({root}) => {
    for (const {actor,role} of actors) {
      const follow = attach(actor, role, root)
      if (follow) followBasket = follow
    }
  }).catch(error => console.warn('Village accessories unavailable', error))
  return {
    ready,
    update(time: number, speaker?: string) {
      followBasket?.()
      for (const {actor,face} of actors)
        if (actor.visible) face?.update(time,actor.name === speaker)
    },
  }
}


export function dressLocal(actor: Object3D, template: string, index: number, dye: number) {
  const role = template.split('/').at(-1)!
  if (Object.hasOwn(profiles, role)) return dress(actor, role as Role, index, dye)
}
