import { Matrix4, Mesh, MeshStandardMaterial, type Object3D } from 'three'

// Work in the grip frame in metres. Each part can have a different transform.
// Leave shared asset materials and the selected smith's finish untouched.
export function bladeWear() {
  const level = { value: 0 }
  let current: Object3D | undefined
  const undo: (() => void)[] = []
  function clear() {
    for (const restore of undo) restore()
    undo.length = 0
    current = undefined
    level.value = 0
  }
  function stain(root: Object3D | undefined, force: number) {
    if (!root?.userData.blade) return
    if (current !== root) {
      clear()
      current = root
      root.updateWorldMatrix(true, true)
      const inverse = root.matrixWorld.clone().invert()
      const [start, end] = root.userData.blade
      root.traverse((node) => {
        if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return
        const base = node.material
        const mat = base.clone()
        const grip = new Matrix4().multiplyMatrices(inverse, node.matrixWorld)
        mat.onBeforeCompile = (s) => {
          s.uniforms.gripFrame = { value: grip }
          s.uniforms.stain = level
          s.uniforms.edgeStart = { value: Math.max(start, end - 0.38) }
          s.vertexShader =
            'uniform mat4 gripFrame; varying vec3 edgePoint;\n' +
            s.vertexShader.replace(
              '#include <begin_vertex>',
              `
              #include <begin_vertex>
              edgePoint = (gripFrame * vec4(position,1.)).xyz;
            `,
            )
          s.fragmentShader =
            'uniform float stain,edgeStart; varying vec3 edgePoint;\n' +
            s.fragmentShader.replace(
              '#include <map_fragment>',
              `
              #include <map_fragment>
              float run = sin(421.*edgePoint.x+188.*edgePoint.z+edgePoint.y*19.);
              float fleck = sin(dot(floor(edgePoint*380.),vec3(13.,71.,29.)));
              float smear = smoothstep(-.035,.09,edgePoint.y-edgeStart+.04*run+.02*fleck);
              diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.128,.005,.002),
                stain * smear * (.69+.15*run+.13*fleck));
            `,
            )
        }
        node.material = mat
        undo.push(() => {
          if (node.material === mat) node.material = base
          mat.dispose()
        })
      })
    }
    level.value = Math.min(1, level.value + 0.38 + 0.43 * force)
  }
  function step(dt: number, rain: number) {
    if (!current) return
    level.value -= dt * (0.004 + rain * 0.054)
    if (level.value <= 0) clear()
  }
  return { clear, stain, step }
}
