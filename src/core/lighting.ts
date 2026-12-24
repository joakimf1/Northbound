import './brightest.ts'
import { rays } from '../world/daylight.ts'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import {
  GTAOShader,
  generateMagicSquareNoise,
} from 'three/addons/shaders/GTAOShader.js'

// The picture shows no occlusion past `occluded` metres; leave before the work.
// It goes between the screen and the view 25 times a pixel, by two whole
// matrices in three.js. The camera is a plain perspective one, which takes
// only their diagonals and gives the same numbers.
const occluded = 50
const spacing = 1.65
const nearby = [
  [
    /vec4 clipSpacePosition[\s\S]*?viewSpacePosition\.w;/,
    `float z = cameraNear * cameraFar / ((cameraFar - cameraNear) * depth - cameraFar);
			vec2 reach = vec2(cameraProjectionMatrixInverse[0][0], cameraProjectionMatrixInverse[1][1]);
			return vec3((1.0 - 2.0 * screenPosition) * reach * z, z);`,
  ],
  [
    /vec4 sampleClipPos[\s\S]*?\* 0\.5 \+ 0\.5;/,
    `vec2 lens = vec2(cameraProjectionMatrix[0][0], cameraProjectionMatrix[1][1]);
			vec2 sampleUv = 0.5 - 0.5 * sampleViewPos.xy * lens / sampleViewPos.z;`,
  ],
  // Four steps along each line, spaced by a power that is always the same.
  [
    /pow\(float\(j \+ 1\) \/ float\(STEPS\), distanceExponent\)/,
    `vec4(${[1, 2, 3, 4].map((step) => ((step / 4) ** spacing).toFixed(5))})[j]`,
  ],
  [
    /vec3 viewPos = getViewPosition\(vUv, depth\);/,
    `$&
			if (viewPos.z < -${occluded.toFixed(1)}) { gl_FragColor = vec4(1.); return; }`,
  ],
].reduce((shader, [from, to]) => {
  if (!(from as RegExp).test(shader)) throw new Error('The occlusion shader does not fit this three.js')
  return shader.replace(from as RegExp, to as string)
}, GTAOShader.fragmentShader)

// The opaque scene supplies depth and HDR radiance once. Reconstruct normals
// from depth instead of drawing animated meshes again with a replacement material.
export function lighting(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  sun: T.Vector3,
) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const projectedSun = new T.Vector4()
  const target = new T.WebGLRenderTarget(1, 1, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const ambient = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const u = T.UniformsUtils.clone(GTAOShader.uniforms)
  u.tDepth.value = target.depthTexture
  u.tNoise.value = generateMagicSquareNoise(5)
  u.cameraNear.value = camera.near
  u.cameraFar.value = camera.far
  u.cameraProjectionMatrix.value = camera.projectionMatrix
  u.cameraProjectionMatrixInverse.value = camera.projectionMatrixInverse
  u.radius.value = 0.64
  u.thickness.value = 0.67
  u.scale.value = 1.22
  const occlusion = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: u,
      defines: { ...GTAOShader.defines, NORMAL_VECTOR_TYPE: 0, SAMPLES: 12 },
      vertexShader: GTAOShader.vertexShader,
      fragmentShader: nearby,
      depthTest: false,
      depthWrite: false,
    }),
  )
  const solar = new T.Vector3(),
    texel = new T.Vector2()
  const composite = new FullScreenQuad(
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: target.texture },
        depthMap: { value: target.depthTexture },
        ao: { value: ambient.texture },
        pixel: { value: texel },
        rays,
        solar: { value: projectedSun },
        nearZ: { value: camera.near },
        farZ: { value: camera.far },
      },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
   varying vec2 v;
   uniform sampler2D image,ao;
   uniform highp sampler2D depthMap;
   uniform vec2 pixel;
   uniform float rays;uniform vec4 solar;
   uniform float nearZ,farZ;
   float meters(vec2 p){
    float z=texture2D(depthMap,p).r;
    return nearZ*farZ/(farZ-z*(farZ-nearZ));
   }
   vec3 glow(float lod){
    vec2 s=pixel*exp2(lod)*.54;
    vec3 sum=textureLod(image,v+s,lod).rgb+textureLod(image,v-s,lod).rgb
     +textureLod(image,v+vec2(s.x,-s.y),lod).rgb+textureLod(image,v-vec2(s.x,-s.y),lod).rgb;
    return max(sum*.25-vec3(.39),vec3(0.));
   }
   void main(){
    float d=meters(v);
    vec3 c=texture2D(image,v).rgb;
    if(d<${occluded.toFixed(1)}){
     float a=0.,weights=0.;
     for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 p=v+pixel*vec2(i,j)*1.45;
      float w=1./(1.+abs(meters(p)-d)*24.);
      a+=texture2D(ao,p).r*w;
      weights+=w;
     }
     c*=mix(.29+.71*a/weights,1.,smoothstep(24.,${occluded.toFixed(1)},d));
    }
    vec2 ray=solar.xy-v;
    float r=length(ray*vec2(pixel.y/pixel.x,1.));
    if(rays>0. && solar.z>0. && r<.62){
     // Integrate visible sky along the projected sun ray. Occluders
     // interrupt the beams and foreground surfaces receive less haze.
     float scatter=0.;
     float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     for(int i=0;i<16;i++){
       vec2 p=v+ray*((float(i)+jitter)*.056);
       if(all(greaterThan(p,vec2(0.)))&&all(lessThan(p,vec2(1.))))
        scatter+=smoothstep(.999998,1.,texture2D(depthMap,p).r);
     }
     c+=mix(vec3(1.,.59,.29),vec3(.87,.88,1.),smoothstep(.1,.65,solar.w))*rays*scatter*.018*exp(-4.8*r)*smoothstep(.5,15.,d);
    }
    c+=glow(2.)*.135+glow(4.)*.20+glow(5.4)*.21;
    // Separate cool shade from amber low-angle light without lifting black
    // or tinting white. Keep the grading in the optional composite pass.
    float lum=dot(c,vec3(.2126,.7152,.0722));
    float lowSun=rays*(1.-smoothstep(.08,.54,solar.w));
    c*=mix(vec3(.94,1.,1.068),vec3(1.),smoothstep(.015,.21,lum));
    c+=vec3(.105,.023,-.052)*lowSun*lum*(1.-smoothstep(.3,.9,lum));
    // Filmic shoulder in linear space, then a single display conversion.
    c=max(vec3(0.),c*1.05+.001);
    c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
    gl_FragColor = sRGBTransferOETF(gl_FragColor);
   }`,
    }),
  )
  // Filter high contrast edges in display space after tone mapping.
  const display = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const aa = new FullScreenQuad(
    new T.ShaderMaterial({
      ...FXAAShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: display.texture },
        resolution: { value: texel },
      },
    }),
  )
  function resize(occlusionScale = 0.6) {
    const size = renderer.getDrawingBufferSize(new T.Vector2())
    const w = Math.max(1, size.x),
      h = Math.max(1, size.y)
    target.setSize(w, h)
    display.setSize(w, h)
    ambient.setSize(
      Math.ceil(w * occlusionScale),
      Math.ceil(h * occlusionScale),
    )
    u.resolution.value.set(ambient.width, ambient.height)
    texel.set(1 / w, 1 / h)
  }
  function draw(scene: T.Scene, enhanced: boolean) {
    if (!enhanced) {
      renderer.render(scene, camera)
      return
    }
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    const facing = solar
      .copy(sun)
      .transformDirection(camera.matrixWorldInverse).z
    if (facing < -0.001)
      solar
        .copy(sun)
        .multiplyScalar(1000)
        .add(camera.position)
        .project(camera)
        .multiplyScalar(0.5)
        .addScalar(0.5)
    solar.z = facing < -0.001 ? -facing : 0
    projectedSun.set(solar.x, solar.y, solar.z, sun.y)
    renderer.setRenderTarget(ambient)
    occlusion.render(renderer)
    renderer.setRenderTarget(display)
    composite.render(renderer)
    renderer.setRenderTarget(null)
    aa.render(renderer)
  }
  return { draw, resize }
}
