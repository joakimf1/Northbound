// Original metre-scale fittings for Ravnhavn. Batch by moving part and
// keep the small silhouettes out of the mirror and shadow passes.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

function batch() {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tone = new T.Color(color)
    const colors = new Float32Array(g.attributes.position!.count * 3)
    for (let i = 0; i < colors.length; i += 3) tone.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(g.translate(x, y, z))
  }
  function finish(name: string) {
    const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({
      vertexColors: true, roughness: .74, side: T.DoubleSide,
    }))
    mesh.name = name
    mesh.receiveShadow = true
    mesh.layers.set(1)
    for (const part of parts) part.dispose()
    return mesh
  }
  return { add, finish }
}

const brass = 0xd5a354, iron = 0x413a39
const loop = (r: number, wire: number) => new T.TorusGeometry(r, wire, 6, 24)

function scales() {
  const { add, finish } = batch()
  add(new T.BoxGeometry(.026, .03, .24), iron, 0, 0, -.102)
  add(loop(.054, .012), brass, 0, -.045, 0)
  add(new T.BoxGeometry(.8, .034, .036), brass, 0, -.11, 0)
  add(new T.ConeGeometry(.035, .16, 8).rotateZ(Math.PI), iron, 0, -.19, 0)
  for (const x of [-.36, .36]) {
    add(loop(.03, .009), iron, x, -.14, 0)
    // The chains meet the rim at three equally spaced points.
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3
      add(new T.CylinderGeometry(.005, .005, Math.hypot(.32, .16), 5)
        .rotateZ(Math.atan(.5)).rotateY(a), 0x865836,
        x + .08 * Math.cos(a), -.32, -.08 * Math.sin(a))
    }
    add(loop(.16, .009).rotateX(Math.PI / 2), brass, x, -.48, 0)
    add(new T.LatheGeometry([
      new T.Vector2(0, -.054), new T.Vector2(.095, -.049),
      new T.Vector2(.144, -.025), new T.Vector2(.16, 0),
    ], 24), 0xb57840, x, -.48, 0)
  }
  const beam = finish('ravnhavn:market/scales')
  beam.position.set(-.88, 2.16, 1.2)
  return beam
}

function smithSign() {
  const { add, finish } = batch()
  // Both faces carry a raised hammer framed by brass studs.
  for (let row = -2; row <= 2; row++) {
    const width = 2 * Math.sqrt(.39 ** 2 - (row * .15) ** 2)
    add(new T.BoxGeometry(width, .147, .049), row % 2 ? 0x7f3927 : 0x903f28, 0, row * .15, 0)
  }
  add(loop(.357, .033), iron, 0, 0, 0)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    add(new T.SphereGeometry(.021, 8, 6).scale(1, 1, 2), brass,
      .356 * Math.cos(a), .356 * Math.sin(a), 0)
  }
  for (const d of [-1, 1]) {
    add(new T.BoxGeometry(.061, .45, .025).rotateZ(-.58), brass, -.035, -.054, d * .034)
    add(new T.BoxGeometry(.32, .131, .036).rotateZ(-.58), 0xf6dbaa, .08, .126, d * .04)
    add(new T.CylinderGeometry(.012, .012, .74, 6), iron, d * .18, .69, 0)
  }
  const sign = finish('ravnhavn:forge/hammer')
  sign.rotation.y = Math.PI / 2
  sign.position.set(2.45, 2.48, 0)
  return sign
}

function herringGull() {
  const body = batch(), head = batch()
  const oval = (x: number, y: number, z: number) => new T.SphereGeometry(1, 16, 10).scale(x, y, z)
  const white = 0xf7f3e7, slate = 0x8595a5, ink = 0x20212a, foot = 0xca846c
  body.add(oval(.098, .11, .206).rotateX(-.16), white, 0, .202, 0)
  body.add(oval(.078, .136, .083).rotateX(.37), white, 0, .287, .126)
  body.add(oval(.084, .023, .159).rotateX(.13), white, 0, .219, -.156)
  for (const side of [-1, 1]) {
    body.add(oval(.046, .076, .192).rotateX(.12), slate, .063 * side, .239, -.04)
    // Overlap the wing coverts, with a pale trailing edge.
    for (let i = 0; i < 5; i++) {
      const y = .21 + .015 * i
      const x = side * (.094 - .001 * (i - 2) ** 2)
      body.add(oval(.014, .021, .11).rotateX(-.14), i % 2 ? 0x788ba1 : slate,
        x, y, -.041 - .008 * i)
      body.add(oval(.011, .014, .032).rotateX(-.14), 0xc9d2d5,
        x, y - .013, -.127 - .008 * i)
    }
    for (let i = 0; i < 3; i++) {
      const x = side * (.069 - .015 * i)
      body.add(oval(.018, .018, .116).rotateX(-.16), ink, x, .219 + .017 * i, -.204 - .012 * i)
      body.add(oval(.014, .014, .016), white, x, .203 + .017 * i, -.3 - .012 * i)
    }
    body.add(new T.CylinderGeometry(.008, .006, .152, 7).rotateX(-.14), foot, side * .043, .079, 0)
    body.add(oval(.024, .009, .047).rotateX(.47), foot, side * .043, -.01, .036)
    head.add(oval(.01, .012, .012), 0xf4bc47, side * .065, .054, .049)
    head.add(oval(.007, .008, .008), ink, side * .071, .054, .05)
  }
  head.add(oval(.074, .079, .089), white, 0, .039, .024)
  head.add(oval(.021, .017, .068).rotateX(.1), 0xe8a428, 0, .027, .131)
  head.add(oval(.018, .01, .014), 0xcb4825, 0, .016, .175)
  const bird = body.finish('ravnhavn:market/gull')
  const neck = head.finish('gull:head')
  neck.position.set(0, .35, .148)
  bird.add(neck)
  bird.position.set(.84, 2.735, 0)
  bird.rotation.y = -1.08
  return { bird, neck }
}

export function dressQuay(forge: T.Object3D, stall: T.Object3D) {
  const { bird, neck } = herringGull()
  const balance = scales()
  forge.add(smithSign())
  stall.add(bird, balance)
  return (time: number, wind: number) => {
    // Brief glances with pauses, then a slower dip towards the counter.
    neck.rotation.y = .84 * Math.tanh(5 * Math.sin(time * 1.13 + Math.sin(time * .72)))
    neck.rotation.x = .07 + .55 * Math.max(0, Math.sin(time * 1.69)) ** 8
    balance.rotation.x = .034 * wind * Math.sin(time * 4.3 + .4 * Math.sin(time))
  }
}
