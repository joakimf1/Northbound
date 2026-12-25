import './brightest.ts'
import { day, rays } from '../world/daylight.ts'
import type { MirrorPass } from '../world/sea.ts'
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

/**
 * How much of the light the picture takes in, by night (0) and by day (1).
 * The filmic curve holds the shade down, so a day needs more than a night,
 * which should stay dark around its lamps. Without the effects no lamp has a
 * glow around it, and the night takes in a little more.
 */
export const exposure = (daylight: number, enhanced = true) => {
  const night = enhanced ? 1.05 : 1.4
  return night + (1.7 - night) * daylight
}

/** The filmic shoulder in linear space, just before the display conversion. */
const filmic = `
 vec3 filmic(vec3 c){
  c=max(vec3(0.),c);
  return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
 }`
// A game without the effects draws straight to the canvas, and takes in the
// light in the materials instead. The curve goes where they convert their
// colours, which is a place that every shader passes, the haze's too.
const chunks = T.ShaderChunk
for (const [name, from, to] of [
  ['tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `${filmic}
 vec3 CustomToneMapping( vec3 color ) { return filmic( toneMappingExposure * color + .001 ); }`],
  ['tonemapping_fragment', 'gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );', ''],
  ['colorspace_pars_fragment', 'vec4 sRGBTransferOETF( in vec4 value ) {', `$&
 #ifdef TONE_MAPPING
  value.rgb = toneMapping( value.rgb );
 #endif`],
] as const) {
  if (!chunks[name].includes(from)) throw new Error(`The ${name} of this three.js does not fit`)
  chunks[name] = chunks[name].replace(from, to)
}

/** Glow and sunbeams are soft, so they are worked out at this share of the size. */
const haloScale = 1 / 4

// The opaque scene supplies depth and HDR radiance once. Reconstruct normals
// from depth instead of drawing animated meshes again with a replacement material.
export function lighting(
  renderer: T.WebGLRenderer,
  camera: T.PerspectiveCamera,
  sun: T.Vector3,
) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  // The canvas is multisampled only when the game starts without the effects.
  const smooth = renderer.getContextAttributes()?.antialias === true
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
  const across = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
  // Glow in rgb, sunbeams in a.
  const halo = new T.WebGLRenderTarget(1, 1, {
    type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    depthBuffer: false,
  })
  const aura = new FullScreenQuad(
    new T.ShaderMaterial({
      name: 'Halo',
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: target.texture },
        depthMap: { value: target.depthTexture },
        pixel: { value: texel },
        rays,
        solar: { value: projectedSun },
      },
      vertexShader: across,
      fragmentShader: `
   varying vec2 v;
   uniform sampler2D image;
   uniform highp sampler2D depthMap;
   uniform vec2 pixel;
   uniform float rays;uniform vec4 solar;
   // A round spot around a spark, where fewer readings would leave a square.
   vec3 glow(float lod){
    vec2 s=pixel*exp2(lod);
    vec3 sum=textureLod(image,v,lod).rgb*4.;
    sum+=2.*(textureLod(image,v+vec2(s.x,0.),lod).rgb+textureLod(image,v-vec2(s.x,0.),lod).rgb
     +textureLod(image,v+vec2(0.,s.y),lod).rgb+textureLod(image,v-vec2(0.,s.y),lod).rgb);
    sum+=textureLod(image,v+s,lod).rgb+textureLod(image,v-s,lod).rgb
     +textureLod(image,v+vec2(s.x,-s.y),lod).rgb+textureLod(image,v-vec2(s.x,-s.y),lod).rgb;
    return clamp(sum/16.-vec3(.39),0.,4.);
   }
   void main(){
    float beams=0.;
    vec2 ray=solar.xy-v;
    float r=length(ray*vec2(pixel.y/pixel.x,1.));
    if(rays>0. && solar.z>0. && r<.62){
     // Integrate visible sky along the projected sun ray. Occluders
     // interrupt the beams.
     float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     for(int i=0;i<24;i++){
       vec2 p=v+ray*((float(i)+jitter)*.0375);
       if(all(greaterThan(p,vec2(0.)))&&all(lessThan(p,vec2(1.))))
        beams+=smoothstep(.999998,1.,texture2D(depthMap,p).r);
     }
     beams*=.012*exp(-4.8*r);
    }
    gl_FragColor=vec4(glow(2.)*.135+glow(4.)*.20+glow(5.4)*.21,beams);
   }`,
    }),
  )
  const gain = { value: 1 }
  const composite = new FullScreenQuad(
    new T.ShaderMaterial({
      name: 'Composite',
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: target.texture },
        depthMap: { value: target.depthTexture },
        ao: { value: ambient.texture },
        halo: { value: halo.texture },
        pixel: { value: texel },
        rays,
        solar: { value: projectedSun },
        exposure: gain,
        nearZ: { value: camera.near },
        farZ: { value: camera.far },
      },
      vertexShader: across,
      fragmentShader: `${filmic}
   varying vec2 v;
   uniform sampler2D image,ao,halo;
   uniform highp sampler2D depthMap;
   uniform vec2 pixel;
   uniform float rays,exposure;uniform vec4 solar;
   uniform float nearZ,farZ;
   float meters(vec2 p){
    float z=texture2D(depthMap,p).r;
    return nearZ*farZ/(farZ-z*(farZ-nearZ));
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
    // Foreground surfaces receive less haze from the sunbeams.
    vec4 soft=texture2D(halo,v);
    c+=soft.rgb+mix(vec3(1.,.59,.29),vec3(.87,.88,1.),smoothstep(.1,.65,solar.w))*rays*soft.a*smoothstep(.5,15.,d);
    // Separate cool shade from amber low-angle light without lifting black
    // or tinting white. Keep the grading in the optional composite pass.
    float lum=dot(c,vec3(.2126,.7152,.0722));
    float lowSun=rays*(1.-smoothstep(.08,.54,solar.w));
    c*=mix(vec3(.94,1.,1.068),vec3(1.),smoothstep(.015,.21,lum));
    c+=vec3(.105,.023,-.052)*lowSun*lum*(1.-smoothstep(.3,.9,lum));
    gl_FragColor=sRGBTransferOETF(vec4(filmic(c*exposure+.001),1.));
    // A grain too fine to see keeps the evening sky from showing steps.
    gl_FragColor.rgb+=(fract(52.982919*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
   }`,
    }),
  )
  // The scene as it is, for a game that turned the effects off on the way.
  const plain = new FullScreenQuad(
    new T.ShaderMaterial({
      name: 'Plain',
      depthTest: false,
      depthWrite: false,
      uniforms: { image: { value: target.texture }, exposure: gain },
      vertexShader: across,
      fragmentShader: `${filmic}
   varying vec2 v;uniform sampler2D image;uniform float exposure;
   void main(){gl_FragColor=sRGBTransferOETF(vec4(filmic(textureLod(image,v,0.).rgb*exposure+.001),1.));}`,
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
    halo.setSize(Math.ceil(w * haloScale), Math.ceil(h * haloScale))
    ambient.setSize(
      Math.ceil(w * occlusionScale),
      Math.ceil(h * occlusionScale),
    )
    u.resolution.value.set(ambient.width, ambient.height)
    texel.set(1 / w, 1 / h)
  }
  function draw(scene: T.Scene, enhanced: boolean, mirror: MirrorPass) {
    // The mirror and the picture show the same moment: place everything once.
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    scene.matrixWorldAutoUpdate = false
    mirror(renderer, scene, camera)
    picture(scene, enhanced)
    scene.matrixWorldAutoUpdate = true
  }
  function picture(scene: T.Scene, enhanced: boolean) {
    gain.value = exposure(day.value, enhanced)
    if (!enhanced && smooth) {
      renderer.toneMapping = T.CustomToneMapping
      renderer.toneMappingExposure = gain.value
      renderer.render(scene, camera)
      renderer.toneMapping = T.NoToneMapping
      return
    }
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    if (!enhanced) {
      renderer.setRenderTarget(display)
      plain.render(renderer)
      renderer.setRenderTarget(null)
      aa.render(renderer)
      return
    }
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
    renderer.setRenderTarget(halo)
    aura.render(renderer)
    renderer.setRenderTarget(display)
    composite.render(renderer)
    renderer.setRenderTarget(null)
    aa.render(renderer)
  }
  return { draw, resize }
}
