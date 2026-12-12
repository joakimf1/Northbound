import * as T from 'three'
import { windStrength, windTime } from './weather.ts'

export function vegetationWind(
  material: T.Material,
  flexibility: number,
  weight = 'pow(max(0.,position.y),2.)',
) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer)
    shader.uniforms.windStrength = windStrength
    shader.uniforms.windTime = windTime
    shader.vertexShader =
      'uniform float windStrength,windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec2 root = position.xz;
        vec3 wind = vec3(.89,0.,.46);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xz;
          vec3 axisX = normalize(instanceMatrix[0].xyz);
          vec3 axisZ = normalize(instanceMatrix[2].xyz);
          wind = vec3(dot(wind,axisX),0.,dot(wind,axisZ));
        #endif
        float front = sin(dot(root,vec2(.19,.10))-windTime*1.6);
        float flutter = sin(dot(root,vec2(-.77,.89))+windTime*3.8);
        float push = (.57+.34*front+.09*flutter)*windStrength;
        transformed += wind*(${weight})*push*${flexibility.toFixed(4)};
      `,
      )
  }
  material.customProgramCacheKey = () =>
    `vegetation:${material.type}:${flexibility}:${weight}`
}

export function vegetationDepth(flexibility: number, map?: T.Texture) {
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    ...(map ? { map, alphaTest: 0.34, side: T.DoubleSide } : {}),
  })
  vegetationWind(depth, flexibility)
  return depth
}
