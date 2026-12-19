import * as T from 'three'
import { random } from './cove.ts'

// One cutout atlas for both levels and the shadow pass. Each spray forks
// from the centre so that its stem meets the solid limb in the mesh.
export function birchSpray() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const rng = random(9391)
  ctx.lineCap = 'round'
  for (let j=0;j<19;j++) {
    const angle = 2.4*j
    const length = 54+54*rng()
    const x = Math.cos(angle)*length, y = Math.sin(angle)*length
    ctx.strokeStyle = '#887b61'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(128,128)
    ctx.lineTo(128+x,128+y)
    ctx.stroke()
    for (let i=0;i<40;i++) {
      const t = Math.sqrt(rng()), spread = (rng()-.5)*.42
      const u = 128+x*t-y*spread, v = 128+y*t+x*spread
      ctx.fillStyle = ['#b2b48d','#d0d8ae','#f1ebbf','#929e78'][i%4]!
      ctx.beginPath()
      ctx.ellipse(u,v,5+rng()*6,3+rng()*3,angle+spread*5,0,2*Math.PI)
      ctx.fill()
    }
  }
  // Reserve a solid texel patch for the woody limbs.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,16,16)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// A single wrap around each trunk. The trees' different rotations expose
// different strips of the same bark without adding batches to streamed tiles.
export function birchBark() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 2048
  const ctx = canvas.getContext('2d')!
  const rng = random(317)
  const ground = ctx.createLinearGradient(0, 0, 0, canvas.height)
  ground.addColorStop(0, '#afa599')
  ground.addColorStop(.44, '#e2ded1')
  ground.addColorStop(.85, '#ccc5b4')
  ground.addColorStop(1, '#6d685a')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  // Wrap horizontal lenticels across the UV seam. Older bark splits
  // vertically near the soil and carries darker, wider scars.
  for (let i = 0; i < 4400; i++) {
    const x = rng() * canvas.width, y = rng() * canvas.height
    const split = y > 1740 + rng() * 290 && rng() < .48
    const scar = i % 13 === 0
    const width = split ? 1 + rng() * 7 : 2 + rng() * (scar ? 29 : 16)
    const height = split ? 4 + rng() * 28 : .5 + rng() * (scar ? 4 : 1.3)
    const angle = (rng() - .5) * .24
    ctx.globalAlpha = scar || split ? .46 + rng() * .5 : .04 + rng() * .17
    ctx.fillStyle = scar || split ? '#292521' : i % 2 ? '#615749' : '#fffdf4'
    for (const offset of [0, -canvas.width, canvas.width]) {
      ctx.beginPath()
      ctx.ellipse(x + offset, y, width, height, angle, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = T.RepeatWrapping
  map.anisotropy = 2
  return map
}
