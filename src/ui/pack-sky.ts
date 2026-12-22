// The night behind the traveller in the inventory: northern lights over a
// fjord, a faint bearing dial of the kind found on Greenland (thirty-two
// notches and the line the shadow of the pin follows). Embers go before him.
import {
  CanvasTexture, CustomBlending, DataTexture, LinearFilter, LinearMipmapLinearFilter, OneFactor, OneMinusSrcAlphaFactor, RedFormat,
  RepeatWrapping, ShaderMaterial, Vector2,
} from 'three'

// Younger runes in a box one wide and two high, as strokes from point to point.
const stem = [0.3, 0, 0.3, 2], middle = [0.5, 0, 0.5, 2]
const runes: Record<string, number[][]> = {
  f: [stem, [0.3, 0.8, 0.95, 0.1], [0.3, 1.35, 0.95, 0.65]],
  u: [stem, [0.3, 0, 0.9, 0.6, 0.9, 2]],
  þ: [stem, [0.3, 0.5, 0.85, 1, 0.3, 1.5]],
  o: [middle, [0.1, 0.6, 0.9, 1], [0.1, 1, 0.9, 1.4]],
  r: [stem, [0.3, 0, 0.9, 0.5, 0.3, 1, 0.95, 2]],
  k: [stem, [0.3, 1.1, 0.95, 0.35]],
  h: [middle, [0.1, 0.6, 0.9, 1.4], [0.9, 0.6, 0.1, 1.4]],
  n: [middle, [0.15, 0.7, 0.85, 1.2]],
  i: [middle],
  a: [middle, [0.15, 1.2, 0.85, 0.7]],
  s: [[0.2, 0, 0.2, 1.1, 0.8, 0.8, 0.8, 2]],
  t: [middle, [0.05, 0.6, 0.5, 0, 0.95, 0.6]],
  b: [stem, [0.3, 0, 0.85, 0.5, 0.3, 1, 0.85, 1.5, 0.3, 2]],
  m: [middle, [0, 0, 0.5, 0.7, 1, 0]],
  l: [stem, [0.3, 0, 0.9, 0.6]],
  R: [middle, [0, 2, 0.5, 1.3, 1, 2]],
}
/** "North over the sea, by star and wind, home to harbour": the ring's words. */
const words = 'nurþR : ufiR : haf : miþ : stiurnum : uk : uinti : haim : til : hafnaR : '

function dial() {
  const size = 1024, c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.translate(size / 2, size / 2)
  ctx.strokeStyle = '#fff'
  ctx.lineCap = 'round'
  const ring = (r: number, wide: number, strong: number) => {
    ctx.globalAlpha = strong
    ctx.lineWidth = wide
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ring(500, 1.5, 0.8)
  ring(438, 1.2, 0.6)
  ring(430, 1, 0.35)
  ring(332, 1.4, 0.7)
  ring(120, 1, 0.5)
  // The notches along the edge of the dial, eight longer.
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2, half = Math.PI / 32
    ctx.globalAlpha = 0.65
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(332 * Math.cos(a - half), 332 * Math.sin(a - half))
    const tip = i % 4 ? 352 : 376
    ctx.lineTo(tip * Math.cos(a), tip * Math.sin(a))
    ctx.lineTo(332 * Math.cos(a + half), 332 * Math.sin(a + half))
    ctx.stroke()
    if (i % 4 === 0) {
      ctx.globalAlpha = 0.28
      ctx.beginPath()
      ctx.moveTo(120 * Math.cos(a), 120 * Math.sin(a))
      ctx.lineTo(430 * Math.cos(a), 430 * Math.sin(a))
      ctx.stroke()
    }
  }
  // The shadow of the pin through a summer's day, and at the equinox.
  ctx.globalAlpha = 0.6
  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let x = -315; x <= 315; x += 5) ctx.lineTo(x, -Math.sqrt(95 ** 2 + (x * 0.62) ** 2) + 10)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(-318, -96)
  ctx.lineTo(318, -96)
  ctx.stroke()
  // The words, once round.
  const letters = [...words.replaceAll(' ', '')]
  ctx.globalAlpha = 0.9
  letters.forEach((letter, i) => {
    ctx.save()
    ctx.rotate((i / letters.length) * Math.PI * 2)
    ctx.translate(-7, -486)
    ctx.scale(15, 17)
    ctx.lineWidth = 0.13
    if (letter === ':') for (const y of [0.7, 1.3]) { ctx.beginPath(); ctx.moveTo(0.5, y); ctx.lineTo(0.5, y + 0.02); ctx.stroke() }
    for (const line of runes[letter] ?? []) {
      ctx.beginPath()
      for (let k = 0; k < line.length; k += 2) ctx.lineTo(line[k]!, line[k + 1]!)
      ctx.stroke()
    }
    ctx.restore()
  })
  const texture = new CanvasTexture(c)
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  return texture
}

function noise() {
  const n = 256, data = new Uint8Array(n * n)
  let seed = 90137
  for (let i = 0; i < data.length; i++) data[i] = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  const texture = new DataTexture(data, n, n, RedFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** Drawn over the whole canvas; sizes are in CSS pixels from below left. */
export const sky = () => new ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  uniforms: {
    size: { value: new Vector2(1, 1) }, ratio: { value: 1 }, time: { value: 0 },
    /** The middle of the figure, and the height of the bar along the top. */
    middle: { value: new Vector2() }, bar: { value: 0 },
    dial: { value: dial() }, grain: { value: noise() },
  },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform vec2 size, middle; uniform float ratio, time, bar; uniform sampler2D dial, grain;
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); return texture2D(grain, (i + f*f*(3.-2.*f) + .5)/256.).r; }
    float cloud(vec2 p) { return .54*n(p) + .28*n(p*2.03 + 7.) + .13*n(p*4.1 + 13.) + .05*n(p*8.3 + 3.); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.55); }
    // One curtain of light hanging above the line it follows.
    float curtain(vec2 p, float at, float t, float seed) {
      float foot = at + .13*sin(p.x*1.7 + seed + t*.05) + .17*(cloud(vec2(p.x*1.3 + seed*3., t*.035)) - .5);
      float up = p.y - foot;
      float rays = .45 + .55*n(vec2(p.x*17. + 5.*n(vec2(p.x*3., seed)) + t*.12, seed*9.)) + .3*n(vec2(p.x*47. - t*.2, seed));
      float folds = smoothstep(.28, .75, cloud(vec2(p.x*1.1 - t*.02 + seed*5., t*.03 + seed)));
      return smoothstep(-.015, .035, up)*exp(-max(up, 0.)*5.2)*rays*folds;
    }
    void main() {
      vec2 px = gl_FragCoord.xy/ratio;
      float y = px.y/size.y;
      vec2 p = vec2((px.x - middle.x)/size.y, y);
      vec3 c = mix(vec3(.010, .030, .037), vec3(.024, .092, .112), smoothstep(.12, .72, y));
      c = mix(c, vec3(.012, .040, .056), smoothstep(.7, 1.05, y));
      // Stars, few and small.
      vec2 cell = floor(px/13.), in_cell = fract(px/13.) - .5;
      float s = hash(cell);
      if (s > .955 && y > .34) {
        vec2 off = (vec2(hash(cell + 3.), hash(cell + 9.)) - .5)*.7;
        float glint = .55 + .45*sin(time*(.6 + 2.*hash(cell + 5.)) + 40.*s);
        c += vec3(.62, .82, .86)*smoothstep(.1*fract(s*91.) + .045, .0, length(in_cell - off))*glint*.75*smoothstep(.34, .6, y);
      }
      float a = curtain(p, .56, time, 1.), b = curtain(p*vec2(.8, 1.), .7, time*1.2, 4.);
      vec3 low = vec3(.10, .58, .47), high = vec3(.07, .30, .46);
      c += mix(low, high, smoothstep(.55, .95, y))*a*.5 + mix(low, vec3(.16, .24, .48), smoothstep(.65, 1., y))*b*.32;
      // The fjord: two ridges and what they leave of the light on the water.
      float far = .30 + .07*cloud(vec2(p.x*2.1 + 9., 1.)) + .035*abs(p.x), near = .17 + .15*cloud(vec2(p.x*1.4 + 31., 5.)) + .05*abs(p.x);
      c = mix(c, vec3(.010, .040, .048), smoothstep(.004, -.004, y - far)*.62);
      c = mix(c, vec3(.005, .018, .023), smoothstep(.004, -.004, y - near)*.9);
      c += vec3(.02, .10, .10)*exp(-pow((y - .17)*26., 2.))*.22*n(vec2(p.x*4., y*190. + time*.6));
      // Mist round the figure, to lift it from the dark.
      vec2 q = (px - middle - vec2(0., size.y*.04))/size.y;
      c += vec3(.03, .125, .14)*exp(-dot(q*vec2(1.5, 1.), q*vec2(1.5, 1.))*7.)*(.6 + .5*cloud(q*3. + vec2(time*.03, 0.)));
      // The dial turns a little, never round.
      float turn = .09*sin(time*.045), r = .47;
      vec2 d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn))*q/r;
      if (max(abs(d.x), abs(d.y)) < 1.) c += vec3(.16, .62, .54)*texture2D(dial, d*.5 + .5).a*.33*(.55 + .6*cloud(d*2. + time*.05));
      // Darker toward the edges, below, and behind the bar along the top.
      vec2 v = px/size - .5;
      c *= 1. - .55*smoothstep(.32, .78, length(v*vec2(.95, .9)));
      float torn = 7.*(cloud(vec2(px.x*.045, 2.)) - .5) + 9.*(cloud(vec2(px.x*.006, 8.)) - .5);
      c = mix(c, vec3(.006, .010, .013), smoothstep(2.5, -2.5, size.y - px.y - bar + torn)*.96);
      c += (hash(px + fract(time)) - .5)/255.*1.6;
      gl_FragColor = vec4(c, 1.);
    }`,
})

/** In front of him, along the bottom: he goes over into the dark and embers. */
export const embers = (night: ShaderMaterial) => new ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
  premultipliedAlpha: true,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  uniforms: night.uniforms,
  // Only the lower part of the picture.
  vertexShader: 'void main() { gl_Position = vec4(position.x, position.y*.24 - .76, 0., 1.); }',
  fragmentShader: `
    uniform vec2 size, middle; uniform float ratio, time; uniform sampler2D grain;
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); return texture2D(grain, (i + f*f*(3.-2.*f) + .5)/256.).r; }
    float cloud(vec2 p) { return .54*n(p) + .28*n(p*2.03 + 7.) + .13*n(p*4.1 + 13.) + .05*n(p*8.3 + 3.); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.55); }
    void main() {
      vec2 e = vec2(gl_FragCoord.x/ratio - middle.x, gl_FragCoord.y/ratio)/size.y;
      float smoke = cloud(vec2(e.x*4.5, e.y*5. - time*.13));
      float dark = smoothstep(.20, .015, e.y + .10*(smoke - .5))*.97;
      float fire = exp(-(e.x*e.x*22. + e.y*e.y*150.))*(.82 + .18*n(vec2(time*2.6, 3.)));
      vec3 c = vec3(.78, .24, .035)*fire*(.15 + 1.1*smoke) + vec3(.35, .22, .05)*pow(fire, 5.);
      for (int i = 0; i < 14; i++) {
        float k = float(i), life = fract(time*(.06 + .06*hash(vec2(k, 1.))) + hash(vec2(k, 2.)));
        vec2 at = vec2((hash(vec2(k, 3.)) - .5)*.56 + .03*sin(life*9. + k), life*.235);
        c += vec3(1., .47, .12)*smoothstep(.0028, .0006, length((e - at)*vec2(1., .6)))*(1. - life)*smoothstep(0., .06, life);
      }
      gl_FragColor = vec4(c, dark);
    }`,
})
