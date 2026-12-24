import { garment, mantles, trousers, tunics, wardrobe, type Part } from '../character/clothes.ts'
import { stancesOf } from '../character/stances.ts'
import { AnimationMixer, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { appearanceKey, beard, build, cloth, hair, original, readAppearance,
  travellerAppearance, type Appearance } from '../character/appearance.ts'

/** `dressed` is told when clothes that had to be fetched are on him. */
export function appearanceEditor(model: Object3D, dressed?: () => void) {
  // Capture the unadorned rig before equipment is attached.
  const portrait = clone(model)
  const apply = travellerAppearance(model, dressed)
  if (!apply) return
  let saved = { ...original }
  try { saved = readAppearance(localStorage.getItem(appearanceKey)) } catch { /* session only */ }
  // A cloak from the bag, over the shoulders he has chosen.
  let cloaked = false
  const wear = () => apply(cloaked ? { ...saved, cloak: 'Wool' } : saved)
  wear()
  const save = () => {
    wear()
    try { localStorage.setItem(appearanceKey, JSON.stringify(saved)) } catch { /* session only */ }
  }
  let preview: ReturnType<typeof createPreview> | undefined

  const open = (panel: HTMLElement, back: () => void) => {
    const view = preview ??= createPreview(portrait)
    const draft = { ...saved }
    let closeUp = false
    let angle = -.32
    function draw() { view.render(draft, closeUp, angle) }
    const layout = document.createElement('div')
    layout.className = 'appearance'
    const controls = document.createElement('div')
    const title = document.createElement('h2')
    title.textContent = 'Traveller'
    controls.append(title)
    const button = (text: string, click: () => void) => {
      const b = document.createElement('button')
      b.textContent = text
      b.onclick = click
      return b
    }
    const groups: (() => void)[] = []
    function row<K extends keyof Appearance>(label: string, key: K, values: Partial<Record<Appearance[K], unknown>>) {
      const field = document.createElement('fieldset')
      const legend = document.createElement('legend')
      legend.textContent = label
      field.append(legend)
      for (const choice of Object.keys(values) as Appearance[K][]) {
        const b = button(key in wardrobe ? garment(key as Part, choice).name : choice, () => {
          draft[key] = choice
          if (key === 'cloak') angle = Math.PI + .34
          else angle = -.32
          closeUp = key === 'hair' || key === 'beard'
          refresh()
        })
        groups.push(() => b.setAttribute('aria-pressed', String(choice === draft[key])))
        field.append(b)
      }
      controls.append(field)
    }
    row('Hair and beard colour', 'hair', hair)
    row('Beard', 'beard', beard)
    row('Build', 'build', build)
    row('Tunic', 'tunic', tunics)
    row('Dye of the travelling tunic', 'cloth', cloth)
    row('Trousers and shoes', 'trousers', trousers)
    row('Shoulders and cloak', 'cloak', mantles)
    if (cloaked) {
      const note = document.createElement('small')
      note.textContent = 'You wear the wool cloak over these.'
      controls.append(note)
    }
    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(button('Reset', () => {
      Object.assign(draft, original)
      closeUp = false
      angle = -.32
      refresh()
    }),
      button('Cancel', back), button('Apply', () => {
        saved = { ...draft }
        save()
        back()
      }))
    controls.append(actions)
    const figure = document.createElement('div')
    const zoom = button('Portrait', () => { closeUp = !closeUp; refresh() })
    figure.className = 'appearance-preview'
    view.canvas.setAttribute('aria-label', 'Traveller preview')
    figure.append(view.canvas, button('Turn left', () => { angle -= .65; draw() }), zoom,
      button('Turn right', () => { angle += .65; draw() }))
    layout.append(figure, controls)
    panel.replaceChildren(layout)
    function refresh() {
      groups.forEach(update => update())
      zoom.textContent = closeUp ? 'Full view' : 'Portrait'
      draw()
    }
    refresh()
  }
  return {
    open,
    /** Puts the wool cloak on him or takes it off. */
    cloak(on: boolean) {
      if (on === cloaked) return
      cloaked = on
      wear()
    },
    /** What he has chosen to wear, also under a cloak from the bag. */
    get look(): Readonly<Appearance> {
      return saved
    },
    put(part: Part, choice: string) {
      if (!Object.hasOwn(wardrobe[part], choice)) return
      saved = { ...saved, [part]: choice }
      save()
    },
  }
}
export type Wardrobe = Pick<NonNullable<ReturnType<typeof appearanceEditor>>, 'look' | 'put'>

// Render only on changes. The preview never moves the live actor or its camera.
function createPreview(portrait: Object3D) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(600, 800, false)
  renderer.setClearColor(0x1b3038, .55)
  const camera = new OrthographicCamera(-.75,.75,1,-1,.01,10)
  const scene = new Scene()
  const key = new DirectionalLight(0xffebd5, 2.4)
  key.position.set(3,4,-4)
  const rim = new DirectionalLight(0xc7e5ff, 2)
  rim.position.set(-3,2,2)
  scene.add(portrait, key, rim, new HemisphereLight(0xfffafa,0xddeeff,1.9))
  let draw = () => {}
  // Clothes that have to be fetched come on a moment later.
  const apply = travellerAppearance(portrait, () => draw())!
  // At ease rather than with his arms out, the way the rig was made.
  const ease = stancesOf('meshy-traveller-male', portrait)?.get('ease')
  if (ease) {
    const mixer = new AnimationMixer(portrait)
    mixer.clipAction(ease).play()
    mixer.setTime(1)
  }
  return {
    canvas: renderer.domElement,
    render(style: Appearance, close: boolean, angle: number) {
      apply(style)
      portrait.rotation.set(0, Math.PI + angle, 0)
      const height = close ? 1.585 : .91
      camera.position.set(0,height,-3)
      camera.lookAt(0,height,0)
      camera.zoom = close ? 3.9 : 1
      camera.updateProjectionMatrix()
      draw = () => renderer.render(scene,camera)
      draw()
    },
  }
}
