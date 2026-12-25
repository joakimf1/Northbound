import { rigCloth } from './cloth-motion.ts'
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial,
  SkinnedMesh, Uint16BufferAttribute, MathUtils,
} from 'three'

export const cloaks = { None: 0, Fur: 0, Leather: 0x563324, Scout: 0x204638, Voyager: 0x233851, Herald: 0x7c2427 }
/** The one in the bag goes over whichever he has chosen. */
export const wool = 0x4a3b2c
export type Cloak = keyof typeof cloaks | 'Wool'
export const cloakColour = (style: Cloak) => (style === 'Wool' ? wool : cloaks[style])

/** Every colour of cloth, and the thread at its edges. */
const thread = { Scout: 0xb59a66, Herald: 0xe3b963, Leather: 0x9a7448 }
const threadOf = (style: Cloak) => new Color(thread[style as keyof typeof thread] ?? 0xccad70)

/** The cloth over his shoulders (`yoke` in garment-traveller.glb), in the colour of `style` or a dye. */
export function yokeCloth(style: Cloak, dye = 0) {
  const material = new MeshStandardMaterial({ side: DoubleSide, roughness: style === 'Leather' ? .72 : .94 })
  const uniforms = { cloth: { value: new Color(dye || cloakColour(style)) }, thread: { value: threadOf(style) }, hide: { value: +(style === 'Leather') } }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = 'varying vec2 sewn; varying vec3 bindPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsewn = uv; bindPoint = position;')
    // `sewn.x` is a tenth of a metre from the edge, `sewn.y` runs along it.
    shader.fragmentShader = 'uniform vec3 cloth, thread; uniform float hide; varying vec2 sewn; varying vec3 bindPoint;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      float edge = sewn.x * 100., blur = max(fwidth(edge), .3);
      float grain = fract(sin(dot(floor(bindPoint * 420.), vec3(16.5, 22.2, 9.1))) * 18765.);
      float fold = sin(bindPoint.x * 61. + 5. * sin(bindPoint.y * 23.)) * sin(bindPoint.z * 47. + bindPoint.y * 19.);
      float ribbon = smoothstep(6. - blur, 6. + blur, edge) * (1. - smoothstep(12. - blur, 12. + blur, edge));
      float cord = smoothstep(16. - blur, 16. + blur, edge) * (1. - smoothstep(18. - blur, 18. + blur, edge));
      float stitch = step(.45, fract(sewn.y * 2.5 / .012)) * smoothstep(8. - blur, 8. + blur, edge) * (1. - smoothstep(10. - blur, 10. + blur, edge));
      vec3 dyed = cloth * (.9 + .1 * grain + .07 * fold);
      diffuseColor.rgb = mix(dyed, thread * (.85 + .2 * grain), mix(max(ribbon, cord * .8), stitch * .8, hide));
    `)
  }
  return material
}

/** How far back his shoulders and that cloth on them go: metres behind the spine, every 8 cm out and every 4 cm from 1.30 up. */
const backs = [[.138, .137, .124, .105], [.141, .14, .125, .1], [.137, .135, .119, .088], [.127, .124, .108, .058], [.113, .108, .085, .015], [.095, .085, .023, -.03]]
function back(x: number, y: number) {
  const across = MathUtils.clamp(Math.abs(x) / .08, 0, 2.999), up = MathUtils.clamp((y - 1.3) / .04, 0, 4.999)
  const i = Math.floor(across), j = Math.floor(up), at = (row: number) => MathUtils.lerp(backs[row]![i]!, backs[row]![i + 1]!, across - i)
  return -MathUtils.lerp(at(j), at(j + 1), up - j)
}

/** How much wider his body is at a place on it, of a build. */
export function girth(breadth: number, x: number, y: number) {
  const smooth = MathUtils.smoothstep
  // Fade towards shoulders, wrists and knees so the sockets stay on the rig.
  return breadth * smooth(y,.43,.78) * (1-smooth(y,1.27,1.51)) * (1-smooth(Math.abs(x),.19,.34))
}

// A pleated back panel in the traveller's bind frame, weighted to the spine
// and hips. The lower panel stays independent of the two swinging legs.
export function drape(mesh: SkinnedMesh, style: Cloak, breadth: number, dye = 0) {
  const bones = ['Spine2','Spine1','Spine','Hips'].map(name =>
    mesh.skeleton.bones.findIndex(b => b.name.endsWith(name)))
  if (bones.includes(-1)) return
  const scout = style === 'Scout', herald = style === 'Herald'
  const positions: number[] = [], colours: number[] = [], indices: number[] = []
  const weights: number[] = [], joints: number[] = []
  const base = new Color(dye || cloakColour(style))
  const trim = threadOf(style)
  const cols = 64, rows = 64
  for (let j=0;j<=rows;j++) {
    const t = j/rows
    for (let i=0;i<=cols;i++) {
      const u = i/cols*2-1, a = Math.abs(u)
      const pleat = Math.cos(u*15 + .5*Math.sin(t*5))
      const end = scout ? .96 + u*.175 + a*.07 : herald ? .59 + .22*(1-a) : .485 + a*a*.13
      // From under the cloth on his shoulders it falls free of his back, and
      // spreads behind his arms.
      const width = (.168 + .092*MathUtils.smoothstep(t,0,.24) + .034*t + .036*Math.sin(t*Math.PI))*(1+breadth*.38)
      const x = u*width + (scout ? -.043*t : 0)
      const hem = 1.29 + .72*Math.max(0,Math.abs(x)-.14)
      const y = (1.332+.02*a*a)*(1-t) + end*t
      const free = 1-MathUtils.smoothstep(y,hem-.055,hem+.006)
      const close = (back(x,y)+.012)*(1+girth(breadth,x,y)*.78)
      const z = MathUtils.lerp(close, -.212 + .036*a*a*(1-t) - .05*t*t - .021*pleat*(.25+t) - Math.max(0,breadth)*.21, free)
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
