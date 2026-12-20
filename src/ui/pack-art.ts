import { DirectionalLight, HemisphereLight, OrthographicCamera, Vector3, WebGLRenderer, type Object3D } from 'three'
import type { ItemDefinition } from '../items/definitions.ts'

// Render the equipped traveller only on changes, from a camera in the actor's frame.
export function packPortrait(root: Object3D) {
  let renderer: WebGLRenderer | undefined
  const camera = new OrthographicCamera(-.79, .79, 1.07, -1.07, .1, 9)
  camera.layers.enableAll()
  const sun = new DirectionalLight(0xffe2bb, 2.4)
  sun.position.set(3, 4, -4)
  const sky = new HemisphereLight(0xfff9ea, 0xc6bcae, 1.9)
  return () => {
    if (!renderer) {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
      renderer.setSize(316, 428, false)
      renderer.domElement.className = 'pack-portrait'
      renderer.domElement.setAttribute('aria-label', 'Traveller in current equipment')
    }
    root.updateWorldMatrix(true, true)
    camera.position.set(.95, 1.16, -3).applyMatrix4(root.matrixWorld)
    camera.lookAt(root.localToWorld(new Vector3(0, .93, 0)))
    sun.target.position.set(0, .93, 0)
    root.add(sun, sun.target, sky)
    try {
      renderer.render(root, camera)
    } finally {
      root.remove(sun, sun.target, sky)
    }
    return renderer.domElement
  }
}

// Small ink and wash drawings in a common 48-unit frame.
export function itemDrawing(item: ItemDefinition) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  ctx.lineWidth = 1.45
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = '#412e20'
  const iron = '#9b9d8f', wood = '#ac713d', cloth = '#748576', red = '#ab583c'
  function draw(path: string, wash?: string) {
    const shape = new Path2D(path)
    if (wash) {
      ctx.fillStyle = wash
      ctx.fill(shape)
    }
    ctx.stroke(shape)
  }
  const family = item.equip?.family
  const name = item.id.split(':')[1] ?? item.id
  if (family === 'shield' || item.category === 'shield') {
    draw('M4 24a20 20 0 1 0 40 0a20 20 0 1 0-40 0', wood)
    draw('M7 24a17 17 0 0 1 17-17v34a17 17 0 0 0 17-17Z', red)
    draw('M18 24a6 6 0 1 0 12 0a6 6 0 1 0-12 0', iron)
  } else if (family === 'bow') {
    draw('M5 7Q41 6 41 43Q36 14 5 7Z', wood)
    draw('M5 7L41 43M10 38L37 11M30 12L37 11L36 18')
  } else if (family === 'spear' || item.category === 'ammunition') {
    draw('M4 42L32 14L34 16L6 44Z', wood)
    draw('M30 15L33 8L45 3L40 15L33 18ZM33 15L43 5', iron)
    if (item.category === 'ammunition') draw('M4 42V35L12 28V36H20L13 43Z', cloth)
    if (name.includes('hunting')) draw('M25 13L35 23')
  } else if (name === 'bearded-axe' || name === 'ravenbite') {
    draw('M8 41L30 7L34 10L12 44Z', wood)
    draw('M22 7L25 3L35 9L45 9Q43 23 29 29Q36 17 29 15Z', name === 'ravenbite' ? '#544d48' : iron)
    draw('M41 9Q40 19 32 25M26 8L31 11')
  } else if (family === 'twoHandedAxe' || name === 'broad-axe') {
    draw('M3 43L28 6L31 8L6 45Z', wood)
    draw('M20 6L23 3Q35 13 45 6Q46 22 32 31Q34 18 20 11Z', iron)
    draw('M41 9Q42 21 32 27M24 9L28 12')
  } else if (family === 'seax') {
    draw('M5 38L16 27L21 32L10 43Z', wood)
    draw('M16 27L29 14L42 11L21 32Z', iron)
    draw('M11 34L14 37M15 24L24 33')
  } else if (family === 'axe' || name.includes('axe')) {
    draw('M5 41Q18 25 34 6L38 9Q20 28 8 44Z', wood)
    draw('M20 6L24 3L33 9Q39 15 45 13Q44 23 33 29L34 21L26 14Z', iron)
    draw('M40 14Q39 20 34 23M24 8L27 5')
  } else if (family === 'sword' || item.category === 'weapon') {
    draw('M5 40L15 30L19 34L9 44Z', wood)
    draw('M13 29L37 5L45 3L43 11L19 35ZM16 32L40 8', iron)
    draw('M9 25L23 39L26 36L12 22Z', wood)
  } else if (name === 'stag-antlers') {
    draw('M21 43Q2 32 6 8Q7 20 12 22L13 11Q13 25 19 28L18 20Q23 29 21 33L25 40Z', '#dbc799')
    draw('M27 43Q46 30 41 5Q40 17 35 21L34 9Q34 23 29 26L30 17Q25 26 27 32L23 40Z', '#dbc799')
    draw('M19 39L24 36M29 39L24 36M10 25L14 30M38 23L34 29')
  } else if (name === 'fishing-line') {
    draw('M7 11L14 7L30 30L23 35Z', wood)
    draw('M8 17L21 10L29 23L15 30Z', cloth)
    draw('M12 19L21 14M15 22L24 17M17 25L27 20Q40 15 40 33Q39 46 31 39L31 34L35 37')
  } else if (item.equip?.slot === 'cloak') {
    draw('M16 8Q24 1 32 8L43 40Q24 46 5 40Z', cloth)
    draw('M14 12Q23 20 34 12M22 17L17 39M26 17L31 39')
    draw('M20 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0', wood)
  } else if (name.includes('fish') || name.includes('cod')) {
    draw('M4 19Q16 6 36 22L44 17L42 34L35 27Q15 36 4 19Z', cloth)
    draw('M15 14Q21 20 14 27M10 19L11 19M22 18L26 21L22 24M29 21L31 24')
  } else if (item.equip?.slot === 'head') {
    draw('M6 30Q7 7 23 7Q41 8 42 30L27 28L25 41H21L20 28Z', iron)
    draw('M7 24Q23 20 41 24M21 8V22M26 8V22')
  } else if (name.includes('ring') || name.includes('line')) {
    draw('M5 24a19 17 0 1 0 38 0a19 17 0 1 0-38 0M11 24a13 11 0 1 1 26 0a13 11 0 1 1-26 0', wood)
  } else if (item.category === 'food') {
    draw('M4 24Q13 2 35 11Q48 19 39 34Q19 45 4 24Z', red)
    draw('M10 23Q17 11 32 15M29 20Q36 17 35 25Q29 30 29 20Z')
  } else if (name.includes('iron') || name.includes('board')) {
    draw('M4 29L30 9L43 14L44 21L18 40L4 36Z', iron)
    draw('M4 29L18 33L43 14M18 33V40')
  } else if (item.equip) {
    draw('M6 14L18 6Q24 15 30 6L42 14L38 25L33 22L36 41H12L15 22L10 25Z', cloth)
    draw('M18 6Q23 23 30 6M14 30H34M14 33H34')
  } else {
    draw('M16 5L24 8L32 5L29 14Q51 42 26 42H18Q0 39 18 14Z', wood)
    draw('M16 14L32 12M17 17L30 15M15 34Q14 29 19 22')
  }
  return canvas
}
