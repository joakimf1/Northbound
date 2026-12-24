import { cover } from './seasons.ts'
import * as T from 'three'
import { windStrength, windTime } from './weather.ts'

export const passer = {value:new T.Vector2(10000,10000)}

/** Leaf colour through the year; `turn` is how much of it goes amber, and
 * `withered` how much of it stands as straw in the snow. */
export const seasonShader = (turn: string, withered = 0) => `
        vec3 leaf = diffuseColor.rgb;
        leaf *= mix(vec3(1.),vec3(.82,1.12,.89),cover.x);
        float pigment = clamp(dot(leaf,vec3(.3,.62,.08)),.018,.62);
        vec3 amber = pigment * mix(vec3(1.46,.44,.12),vec3(1.74,1.02,.21),smoothstep(.05,.33,pigment));
        leaf = mix(leaf,amber,cover.y * ${turn});
        vec3 winter = mix(leaf*vec3(.66,.67,.79),vec3(.62,.71,.8),smoothstep(.015,.42,pigment));${withered ? `
        winter = mix(winter,min(vec3(.44,.31,.15)*(.3+6.5*pigment),vec3(.62,.52,.36)),${withered.toFixed(2)});` : ''}
        diffuseColor.rgb = mix(leaf,winter,cover.z);
`
/** Leaves are drawn on flat cards. One seen from its edge would lie as a bright
 * line through the crown or the grass, and dissolves instead. */
export const edgewiseShader = `
 float facing = abs(dot(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),normalize(vViewPosition)));
 if (facing < .36 && facing < .12+.24*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
`
/** Darker, cooler lower tiers and a small difference between spruces. */
export const crownShader = `
         diffuseColor.rgb *= mix(vec3(.68,.77,.86),vec3(1.31,1.19,1.02),crown)
           * mix(vec3(.89,.98,1.06),vec3(1.14,1.035,.91),treeTint);
`

export function vegetationWind(
  material: T.Material,
  flexibility: number,
  weight = 'pow(max(0.,position.y),2.)',
) {
  const foliage = material instanceof T.MeshLambertMaterial && material.vertexColors &&
    (flexibility !== .034 || !!material.map)
  const evergreen = flexibility === .034
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer)
    if (foliage) {
      shader.uniforms.cover = cover
      shader.fragmentShader = 'uniform vec3 cover;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        ${evergreen ? seasonShader('.13') : flexibility === .07 ? seasonShader('.46', .86) : seasonShader('.89', flexibility === .044 ? 0 : .7)}
        `,
      )
    }
    // Shade the lower branch tiers and let the crown catch warm light.
    // Root-based tint stays constant across the three detail levels.
    if (evergreen && foliage) {
      shader.vertexShader = 'varying float crown, treeTint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         crown = smoothstep(.19, .97, position.y);
         treeTint = .5;
         #ifdef USE_INSTANCING
           treeTint = fract(dot(instanceMatrix[3].xz, vec2(.137,.291)));
         #endif`,
      )
      shader.fragmentShader = 'varying float crown, treeTint;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         ${crownShader}`,
      )
    }
    // Leaves right in front of the camera dissolve instead of filling the
    // view: of a tree, all that comes between the lens and the traveller. The
    // depth pass for shadows has no view position and keeps them.
    if (foliage)
      shader.fragmentShader = 'uniform vec2 passer;\n' + shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
         ${evergreen || flexibility === .044 ? `float reach = clamp(.8*distance(cameraPosition.xz,passer),1.,3.);
         float close = smoothstep(.7*reach,reach,length(vViewPosition));` : 'float close = smoothstep(.9,2.1,length(vViewPosition));'}
         if (close < 1. && close <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;`,
      )
    shader.uniforms.passer = passer
    shader.uniforms.windStrength = windStrength
    shader.uniforms.windTime = windTime
    // Short grass folds under snow. Tree trunks and crop stages stay intact.
    const flatten = foliage && flexibility === .056
    shader.vertexShader = (flatten || flexibility === .07 ? 'uniform vec3 cover;\n' : '') +
      'uniform vec2 passer; uniform float windStrength,windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        ${flatten ? 'transformed.y -= uv.y*.085*cover.z;' : ''}
        vec2 root = position.xz;
        vec3 wind = vec3(.89,0.,.46);
        #ifdef USE_INSTANCING
          root = instanceMatrix[3].xz;
          vec3 axisX = normalize(instanceMatrix[0].xyz);
          vec3 axisZ = normalize(instanceMatrix[2].xyz);
          wind = vec3(dot(wind,axisX),0.,dot(wind,axisZ));
          ${flexibility===.18 || flexibility===.25 || flexibility===.07 || flatten ? `
            vec2 away=(instanceMatrix*vec4(position,1.)).xz-passer;
            float pressure=(1.-smoothstep(.03,.84,length(away)))*smoothstep(.01,.31,position.y);
            transformed.xz += vec2(dot(away,axisX.xz),dot(away,axisZ.xz))*pressure*.77;
            transformed.y -= position.y*pressure*.45;
          ` : ''}
        #endif
        float front = sin(dot(root,vec2(.19,.10))-windTime*1.6);
        float flutter = sin(dot(root,vec2(-.77,.89))+windTime*3.8);
        float surge = sin(dot(root,vec2(.052,.027))-windTime*.53);
        float push = (.53+.30*front+.09*flutter+.15*surge)*windStrength;
        // Tall trunks and branches share a slow gust. Low plants flutter
        // out of phase even within a single instanced tuft.
        float tuft = dot(position.xz,vec2(6.3,4.1));
        float gustPhase = dot(root,vec2(.63,-.38));
        float rustle = sin(gustPhase+tuft+windTime*${flexibility<.05?'1.26':'4.85'});
        float tip = ${weight};
        float windLoad = ${flexibility<.05?'1.0':'.88+.18*rustle'};
        transformed += wind * tip * push * windLoad * ${flexibility.toFixed(4)};
        transformed.xz += vec2(-wind.z,wind.x)*tip*rustle*windStrength*${(flexibility*.115).toFixed(5)};
      `,
      )
  }
  material.customProgramCacheKey = () =>
    `vegetation:${previous.toString()}:${foliage}:${material.type}:${flexibility}:${weight}`
}

export function vegetationDepth(flexibility: number, map?: T.Texture) {
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    ...(map ? { map, alphaTest: 0.34, side: T.DoubleSide } : {}),
  })
  vegetationWind(depth, flexibility)
  return depth
}
