import { MathUtils, Vector4, type MeshStandardMaterial } from 'three'

// The faces have painted eyes and no eyelid bones. Work in the original
// face coordinates so a blink follows the skin through every head turn.
export function blinkAt(time: number, offset: number) {
  const phase = (time + offset) % 12.8
  const lid = (start: number) =>
    MathUtils.smoothstep(phase, start, start + .074) *
    (1 - MathUtils.smoothstep(phase, start + .09, start + .205))
  return lid(1.6) + lid(5.85) + lid(6.16) + lid(10.12)
}

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0]

export function expression(eyes: Vector4, offset: number, units = 1) {
  const state = new Vector4()
  return {
    update(time: number, speaking: boolean, effort = 0) {
      const syllable = .5 + .5 * Math.sin(22 * time + .72 * Math.sin(time * 10))
      const phrase = MathUtils.smoothstep(Math.sin(4.3 * time), -.92, -.22)
      const breath = .5 + .5*Math.sin(time*4.7+.3*Math.sin(1.4*time))
      state.set(Math.max(blinkAt(time, offset), .17*effort), speaking ? syllable * phrase : effort*(.21+.47*breath),
        .0014 * Math.sin(time * 1.3 + offset) + (speaking ? .002 * phrase : 0) - .0032*effort, units)
    },
    shader(shader: Shader, point: string) {
      shader.uniforms.eyeLine = { value: eyes }
      shader.uniforms.expressionState = { value: state }
      const common = `
        uniform vec4 eyeLine, expressionState;
        varying vec3 facePoint;
      `
      shader.vertexShader = common + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        facePoint = ${point} - vec3(eyeLine.x, eyeLine.y, 0.);
        if (facePoint.z > .025 && abs(facePoint.x) < .078) {
          float brow = 1. - smoothstep(.005,.023,abs(facePoint.y-.019));
          float jaw = smoothstep(.045,.082,-facePoint.y) * (1.-smoothstep(.112,.16,-facePoint.y));
          float mask = 1.-smoothstep(.05,.078,abs(facePoint.x));
          transformed.y += mask * expressionState.w * (brow * expressionState.z - jaw * .005 * expressionState.y);
        }
      `)
      shader.fragmentShader = common + shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        if (facePoint.z > .025 && expressionState.x > 0. && abs(facePoint.y) < .014) {
          vec2 eye = vec2((abs(facePoint.x)-eyeLine.z)/.0165,facePoint.y/.0058);
          float curve = .18 * eye.x * eye.x;
          float boundary = mix(1.1,-.56,expressionState.x) + curve;
          float oval = 1. - smoothstep(.79,1.18,length(eye));
          float closed = smoothstep(boundary-.19,boundary+.06,eye.y);
          float lash = 1.-smoothstep(.04,.25,abs(eye.y-boundary));
          vec3 lid = vec3(.55,.255,.145) * eyeLine.w * (.87+.12*eye.y);
          diffuseColor.rgb = mix(diffuseColor.rgb,lid*(1.-.82*lash),oval*max(closed,lash));
        }
      `)
    },
  }
}
