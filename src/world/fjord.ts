import { air, airShader } from './air.ts'
import { vik } from './hrafnfjord.ts'
import { sample } from './region.ts'
import { moon, rotation, aurora, nightShader } from './night.ts'
import { rainfall } from './seasons.ts'
import { day } from './daylight.ts'
import { skyCover, windTime, windStrength } from './weather.ts'
import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'
import { swellShader } from './waves.ts'
import { mountains } from './mountains.ts'

const sun = new T.Vector3(0.13, 0.254, -1).normalize()

function atmosphere(time: T.IUniform<number>) {
  const dome = new T.Mesh(
    new T.SphereGeometry(2800, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        moon,
        rotation,
        aurora,
        day,
        time: windTime,
        cover: skyCover,
        sun: { value: sun },
        ...air,
      },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray = (modelMatrix * vec4(position,1.)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float time, cover,day;
      uniform vec3 sun;
      float hash(vec2 p){return fract(sin(dot(p,vec2(33.5,83.7)))*4768.7);}
      float noise2(vec2 p){
        vec2 a=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
      }
      ${nightShader}
      ${airShader}
      void main(){
        vec3 v = normalize(ray);
        float d = max(0., dot(v,sun));
        vec3 sky = mix(vec3(.39,.48,.59),vec3(.021,.059,.145),smoothstep(-.04,.42,v.y));
        vec2 p=v.xz*2./max(.04,v.y+.07)+vec2(time*.014,0.);
        float clouds=noise2(p)*.5+noise2(2.7*p)*.28+noise2(p*6.)*.15+noise2(p*15.)*.07;
        // A sunlit edge on the cloud bank fading into a cool underside.
        float bank = smoothstep(.41,.73,clouds)*smoothstep(.02,.15,v.y);
        float silver = 4.*bank*(1.-bank)*pow(d,5.)*(1.-cover);
        sky=mix(sky,vec3(.099,.142,.22),bank);
        sky+=vec3(.48,.35,.22)*silver*smoothstep(-.07,.14,sun.y);
        float warm=(1.-smoothstep(.01,.38,abs(sun.y)))*exp(-abs(v.y)*4.);
        vec3 horizon=mix(vec3(.87,.22,.11),vec3(.92,.45,.25),.5+.5*sin(rotation));
        sky=mix(sky,horizon,warm*(.15+.66*d));
        float afterglow = exp(-abs(sun.y+.028)*7.)*exp(-abs(v.y-.1)*6.);
        sky += afterglow*(.1+.9*d*d)*mix(vec3(.42,.105,.045),vec3(.23,.068,.14),bank);
        sky += warm*silver*vec3(.58,.19,.055);
        sky=mix(vec3(.008,.019,.047)*(1.-.8*smoothstep(.0,.5,v.y)),sky,day);
        sky += smoothstep(-.15,.03,sun.y)*vec3(1.,.48,.17) * (.51*pow(d,17.) + .85*pow(d,370.))*(1.-.66*clouds);
        sky += smoothstep(-.01,.01,sun.y)*vec3(2.) * smoothstep(.99979,.99982,d);
        sky+=nightSky(v,clouds);
        sky=mix(sky,vec3(.17,.21,.26)*(.58+clouds)*(.045+.955*day),cover);
        // The same air as the ground and the mountains, so they meet the sky
        // without an edge. The sun's own disc still shows through it.
        float veil = airAmount(v*2600.);
        sky = mix(sky, airTint(v), veil*sqrt(veil)*(1.-.75*smoothstep(.99979,.99982,d)*day));
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
  // Centre the dome on whichever camera draws it (main view or mirror).
  // Fixed at the origin, its far side fell beyond the 3200 m far plane once
  // the player was more than 400 m out, clipping the sky near the horizon.
  dome.frustumCulled = false
  dome.onBeforeRender = (_renderer, _scene, camera) => {
    dome.position.setFromMatrixPosition(camera.matrixWorld)
    dome.updateMatrixWorld()
  }
  return dome
}

function sea() {
  // Periodic waves keep the normal map seamless across UV repeats.
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const u = ((i % size) * Math.PI * 2) / size
    const v = (Math.floor(i / size) * Math.PI * 2) / size
    pixels.set(
      [
        128 +
          22 * Math.sin(5 * u + 7 * v + 2 * Math.sin(3 * v + u)) +
          10 * Math.cos(17 * u - 4 * v),
        128 +
          28 * Math.sin(11 * v + 2 * Math.cos(4 * u)) +
          16 * Math.sin(23 * v + 8 * u + 3 * Math.cos(7 * u + 5 * v)),
        248,
        255,
      ],
      i * 4,
    )
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  const water = new Water(new T.PlaneGeometry(4000, 4000), {
    textureWidth: 512,
    textureHeight: 384,
    waterNormals: texture,
    sunDirection: sun.clone(),
    sunColor: 0xffdcaa,
    waterColor: 0x0e3846,
    distortionScale: 0.66,
    fog: true,
  })
  // Subdivide the playable shore only. The reflection camera stays planar.
  // Keep the dense grid at both harbours. A pair of deep columns spans
  // the crossing so it does not interpolate shoals over open water.
  const columns=144+3+96, stride=columns+1
  const near = new T.PlaneGeometry(columns,256,columns,176).translate(0,71,0)
  const far = water.geometry
  water.geometry = new T.BufferGeometry()
  const a = near.attributes.position!
  for (let i=0;i<a.count;i++) {
    const col=i%stride
    a.setX(i,col<=145 ? -108+1.5*col : vik.x-96+2*(col-147))
  }
  const positions = Array.from(a.array)
  const indices = Array.from(near.index!.array)
  // Join the edge of the detailed surface to a distant, flat perimeter.
  const perimeter = [
    Array.from({ length: stride }, (_, i) => i),
    Array.from({ length: 177 }, (_, i) => i * stride + columns),
    Array.from({ length: stride }, (_, i) => 176 * stride + columns - i),
    Array.from({ length: 177 }, (_, i) => (176 - i) * stride),
  ]
  for (const edge of perimeter) {
    const first = positions.length / 3
    for (const index of edge)
      positions.push(a.getX(index) * 3 - 1700, 71 + (a.getY(index) - 71) * 15, 0)
    for (let i = 0; i < edge.length - 1; i++)
      indices.push(
        edge[i]!,
        edge[i + 1]!,
        first + i,
        edge[i + 1]!,
        first + i + 1,
        first + i,
      )
  }
  water.geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(positions, 3),
  )
  water.geometry.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      Array.from({ length: positions.length }, (_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  )
  // Planar water rotates by -90 degrees around X. Sample the bed once,
  // using negative local Y for world Z. The distant skirt stays deep.
  const bed = new Float32Array(positions.length / 3).fill(-8)
  for (let i = 0; i < a.count; i++)
    if (i%stride!==145 && i%stride!==146 && a.getY(i)<60)
      bed[i] = sample(a.getX(i), -a.getY(i))
  water.geometry.setAttribute('bedHeight', new T.BufferAttribute(bed, 1))
  water.geometry.setIndex(indices)
  near.dispose()
  far.dispose()
  const { material } = water
  material.uniforms.swellTime = material.uniforms.time!
  material.uniforms.windStrength = windStrength
  material.uniforms.day = day
  material.uniforms.rainfall = rainfall
  material.uniforms.inland = { value: 0 }
  material.vertexShader =
    'attribute float bedHeight; varying float shoreDepth;\n' + swellShader +
    material.vertexShader.replace(
      'vec4 mvPosition =  modelViewMatrix * vec4( position, 1.0 );',
      `
      vec3 displaced = position;
      vec2 edge = abs(position.xy - vec2(0.,71.));
      float port = min(edge.x,abs(position.x-${vik.x.toFixed(1)})*1.125);
      float mask = (1.-smoothstep(80.,107.,port))*(1.-smoothstep(99.,127.,edge.y));
      displaced.z += swell(worldPosition.xz) * mask;
      shoreDepth = displaced.z - bedHeight;
      vec4 mvPosition = modelViewMatrix * vec4(displaced,1.);
    `,
    )
  material.fragmentShader =
    `varying float shoreDepth; uniform float day, rainfall, inland;
    float salt(vec2 p) {
      vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float seaLace(vec2 p) {
      vec2 a=floor(p), f=smoothstep(vec2(0.),vec2(1.),fract(p));
      return mix(mix(salt(a),salt(a+vec2(1,0)),f.x),
                 mix(salt(a+vec2(0,1)),salt(a+1.),f.x),f.y);
    }` + swellShader +
    material.fragmentShader
      .replace(
        'vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );',
        `
      vec2 p = worldPosition.xz;
      float wave = swell(p);
      vec2 slope = vec2(swell(p+vec2(.08,0.)),swell(p+vec2(0.,.08))) - wave;
      // Local rain impacts perturb the mirror on the actual wave surface.
      vec2 ripple = vec2(0.);
      float reach = 1.-smoothstep(4.,17.,length(eye.xz-p));
      if(rainfall>.01 && reach>0.){
        vec2 cell = p*2.45;
        vec3 h = fract(floor(cell).xyx * vec3(.1031,.103,.0973));
        h += dot(h,h.yzx+33.33);
        h = fract((h.xxy+h.yzz)*h.zyx);
        float age = fract(swellTime*1.94+h.z);
        vec2 radial = fract(cell)-.5+.29*(h.xy-.5);
        float r = length(radial);
        float crest = (r-.32*age)*27.;
        ripple = radial/max(.02,r)*crest*exp(-crest*crest)
          * (1.-age)*rainfall*reach*.46;
      }
      vec2 tilt = noise.xy*(.59+.15*windStrength)-slope*12.5+ripple;
      vec3 surfaceNormal = normalize(vec3(tilt.x,1.,tilt.y));
    `,
      )
      .replace('float rf0 = 0.3;', 'float rf0 = 0.065;')
      // From far inland the band of sea shows only the tone of the sky.
      .replace(
        'float theta =',
        'reflectionSample = mix(reflectionSample, airTint(vec3(0.,1.,0.)), inland);\n float theta =',
      )
      .replace(
        'vec3( 0.1 ) + reflectionSample * 0.9 + reflectionSample * specularLight',
        'reflectionSample * 0.92',
      )
      .replace(
        'vec3 outgoingLight = albedo;',
        `vec3 outgoingLight = albedo + specularLight*.3*getShadowMask();
         float depth = max(shoreDepth + noise.x*.052,0.);
         // Break foam into short streaks along the crest. Thin the far
         // streaks before individual patches become subpixel highlights.
         if (wave > .073 && windStrength > .95) {
           float nearCrest = 1.-smoothstep(24.,78.,length(eye.xz-p));
           vec2 along = vec2(dot(p,vec2(.96,-.44)),dot(p,vec2(.44,.96))-2.35*swellTime);
           vec2 crestUV = along*vec2(2.9,10.)+noise.xy*.31;
           float bubbles = .64*seaLace(crestUV)+.36*seaLace(crestUV*2.87+swellTime*.43);
           float breaking = smoothstep(.073,.155,wave)*smoothstep(.95,2.35,windStrength);
           float whitecap = breaking*mix(.08,smoothstep(.48,.72,bubbles),nearCrest);
           outgoingLight += whitecap*vec3(.26,.33,.35)*(.08+.92*day);
         }
         if(depth<1.56){
         float shoal = 1.-smoothstep(.05,1.56,depth);
         vec3 bed = mix(vec3(.019,.13,.135),vec3(.23,.21,.123),shoal*shoal);
         float swash = (1.-smoothstep(.02,.19,depth)) * smoothstep(-.38,.62,noise.y+wave*3.);
         outgoingLight = mix(outgoingLight,bed*(.07+.93*day),shoal*(1.-reflectance)*.87);
         vec2 washUV = p*3.8-vec2(.11,.56)*swellTime;
         float frothNoise = .57*seaLace(washUV) + .28*seaLace(washUV*3.3+wave)
                          + .15*seaLace(washUV*9.-swellTime);
         float lace = smoothstep(.39,.7,frothNoise);
         float breaker = 1.-smoothstep(.018,.096,abs(depth-.22-wave*.72-noise.y*.09));
         float wash = depth-.25-.098*sin(swellTime*1.72+.38*p.x)+.075*noise.z;
         float strand = 1.-smoothstep(.012,.065,abs(wash));
         float spume = smoothstep(.49,.66,frothNoise+.18*noise.y);
         float froth = swash+.57*breaker*lace+strand*(.13+.64*spume)
                     + .43*spume*(1.-smoothstep(.03,.46,abs(wash)));
         // A broken band of bubbles left behind as the surge drains back.
         float retreat = .36+.087*sin((swellTime-.65)*1.72+.38*p.x)+.044*noise.z;
         float backwash = 1.-smoothstep(.009,.118,abs(depth-retreat));
         float pockets = smoothstep(.08,.31,abs(frothNoise-.48)+noise.x*.15);
         froth += .36*backwash*(1.-pockets)*(.5+.5*lace);
         outgoingLight = mix(outgoingLight,vec3(.74,.84,.81)*(.06+.94*day),min(.92,froth));
         }`,
      )
  water.rotation.x = -Math.PI / 2
  material.uniforms.size!.value = 4
  material.uniforms.distortionScale!.value = 0.47
  // Reuse the mirror between refreshes only while its projection is fixed.
  // Animated water normals still advance every frame.
  const reflect = water.onBeforeRender
  const view = new T.Matrix4(),
    projection = new T.Matrix4()
  let previous = -Infinity
  water.userData.hz = 30
  water.onBeforeRender = function (...args) {
    if (material.uniforms.inland!.value >= 1) return
    const camera = args[2],
      now = performance.now()
    const still =
      view.equals(camera.matrixWorld) &&
      projection.equals(camera.projectionMatrix)
    // Far inland the fjord is a thin band in the distance: refresh its
    // reflection a few times a second even while the camera moves.
    const distant = water.userData.distant === true
    if ((still || distant) && now - previous < 1000 / (distant ? 8 : water.userData.hz))
      return
    view.copy(camera.matrixWorld)
    projection.copy(camera.projectionMatrix)
    previous = now
    reflect.apply(this, args)
  }
  return water
}

export function createFjord() {
  const scene = new T.Scene(),
    time = { value: 0 }
  // Turns fog on in every material; src/world/air.ts sets its look.
  scene.fog = new T.FogExp2(0x9fb6ca, 0.0022)
  const light = new T.DirectionalLight(0xffd398, 1.71)
  light.castShadow = true
  Object.assign(light.shadow.camera, {
    left: -26,
    right: 26,
    top: 26,
    bottom: -26,
    near: 1,
    far: 120,
  })
  light.shadow.mapSize.set(1536, 1536)
  light.shadow.normalBias = 0.04
  light.shadow.bias = -0.0003
  const water = sea()
  // Cool reflected light on the camera-facing side of the traveller.
  const fill = new T.DirectionalLight(0x94bdff, 0.64)
  fill.position.set(-2, 1, 3)
  // Keep the decorative mountain skyline beyond the walkable terrain.
  const backdrop = mountains()
  backdrop.scale.setScalar(3)
  scene.add(fill)
  scene.add(
    atmosphere(time),
    light,
    light.target,
    new T.HemisphereLight(0xbcd8ff, 0x968374, 1.12),
    backdrop,
    water,
  )
  return { scene, water, time, light, sun, backdrop }
}
