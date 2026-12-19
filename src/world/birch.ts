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
