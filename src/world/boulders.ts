import { stone as roughStone } from './fjord-forms.ts'
import { exposed } from './weather.ts'
import { project, surface } from './grain.ts'
import { nearby } from './nearby.ts'
import * as T from 'three'
import { random, type Land } from './cove.ts'

/** The cove's boulders; its trees are in standing-trees.ts. */
export function boulders(land: Land) {
  const rng = random(1234)
  const dummy = new T.Object3D()
  // The first four of the sequence per tree went to the trees once.
  for (let i = 0; i < land.trees.length * 4; i++) rng()
  const rock = new T.MeshStandardMaterial({ vertexColors: true, ...surface('rock') })
  exposed(rock)
  const root = new T.Group()
  // Full shapes close by, plain ones for the slopes across the valley.
  const meshes = [true, false].map((close) => {
    const basalt = project(roughStone(37, close))
    const position = basalt.attributes.position!
    const tint = []
    for (let i=0;i<position.count;i++){
      const y=position.getY(i)+.13*Math.sin(8*position.getX(i)+4*position.getZ(i))
      const c=new T.Color(0x605e62).lerp(new T.Color(0x687248),T.MathUtils.smoothstep(y,.3,.83))
      tint.push(c.r,c.g,c.b)
    }
    basalt.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    basalt.computeVertexNormals()
    const mesh = new T.InstancedMesh(basalt, rock, land.rocks.length)
    mesh.castShadow = close
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  })
  land.rocks.forEach(({ x, y, z, size }, i) => {
    dummy.position.set(x, y, z)
    dummy.scale.set(size, 0.79 * size, 0.9 * size)
    dummy.rotation.set(rng() * 0.5, rng() * 6, 0.24)
    dummy.updateMatrix()
    for (const mesh of meshes) mesh.setMatrixAt(i, dummy.matrix)
  })
  const fields = [nearby(meshes[0]!, 38), nearby(meshes[1]!, 260, 38)]
  return {
    root,
    update(x: number, z: number) {
      for (const field of fields) field.update(x, z)
    },
  }
}
