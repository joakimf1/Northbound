import './appearance.css'
import { garment, wardrobe, type Part } from '../character/clothes.ts'
import { stancesOf } from '../character/stances.ts'
import { AnimationMixer, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer, type Object3D } from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { appearanceKey, choices, original, readAppearance, travellerAppearance, type Appearance } from '../character/appearance.ts'
import { dyes } from '../character/dyes.ts'
import { beards, complexions, eyeColours, hairColours, hairstyles } from '../character/looks.ts'

type Key = keyof Appearance
/** How the preview shows what a row changes. */
interface View { close?: boolean; angle?: number }
interface Row extends View {
  key: Key
  label: string
  /** Not what the choice is called in the save. */
  name?: (choice: string) => string
  /** Colours are chosen by dots: css, or none for the cloth as it was made. */
  dot?: (choice: string, look: Appearance) => string | undefined
  /** Only while this is so. */
  when?: (look: Appearance) => boolean
}

const css = (hex: number) => '#' + hex.toString(16).padStart(6, '0')
/** His own skin in the middle of his cheek, as a complexion makes it. */
const skin = ([r, g, b]: readonly [number, number, number]) => `color(srgb-linear ${[0.68 * r, 0.34 * g, 0.21 * b].join(' ')})`
const named = (of: Record<string, { name: string }>) => (choice: string) => of[choice]!.name
const worn = (part: Part) => (choice: string) => garment(part, choice).name
const dyed = { name: (choice: string) => choice === 'Made' ? 'As it was made' : choice, dot: (choice: string) => dyes[choice as keyof typeof dyes] ? css(dyes[choice as keyof typeof dyes]) : undefined }
const hair = (choice: string) => css(hairColours[choice as keyof typeof hairColours])
const front = -.32, behind = Math.PI + .34
const pages = {
  'Hair and beard': [
    { key: 'hairstyle', label: 'Hair', name: named(hairstyles), close: true, angle: -.55 },
    { key: 'hair', label: 'Hair colour', dot: hair, close: true, angle: -.55 },
    { key: 'beard', label: 'Beard', name: named(beards), close: true },
    { key: 'beardColour', label: 'Beard colour', name: (choice) => choice === 'Same' ? 'As his hair' : choice, dot: (choice, look) => hair(choice === 'Same' ? look.hair : choice), close: true },
  ],
  'Face and build': [
    { key: 'complexion', label: 'Skin', dot: (choice) => skin(complexions[choice as keyof typeof complexions]), close: true },
    { key: 'eyes', label: 'Eyes', dot: (choice) => css(eyeColours[choice as keyof typeof eyeColours] || 0x838a88), close: true, angle: 0 },
    { key: 'build', label: 'Build' },
  ],
  Clothes: [
    { key: 'tunic', label: 'Tunic', name: worn('tunic') },
    { key: 'cloth', label: 'Dye of the tunic', ...dyed },
    { key: 'trousers', label: 'Trousers and shoes', name: worn('trousers') },
    { key: 'trouserDye', label: 'Dye of the trousers', ...dyed },
    { key: 'cloak', label: 'Shoulders and cloak', name: worn('cloak'), angle: behind },
    { key: 'cloakDye', label: 'Dye of the cloak', ...dyed, angle: behind, when: (look) => look.cloak !== 'None' },
  ],
} satisfies Record<string, readonly Row[]>
type Page = keyof typeof pages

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
  const wear = () => apply(cloaked ? { ...saved, cloak: 'Wool', cloakDye: 'Made' } : saved)
  wear()
  const save = () => {
    wear()
    try { localStorage.setItem(appearanceKey, JSON.stringify(saved)) } catch { /* session only */ }
  }
  let preview: ReturnType<typeof createPreview> | undefined

  const open = (panel: HTMLElement, back: () => void, first: Page = 'Hair and beard') => {
    const view = preview ??= createPreview(portrait)
    const draft = { ...saved }
    let closeUp = true
    let angle = front
    function draw() { view.render(draft, closeUp, angle) }
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', kind = '') => {
      const it = document.createElement(tag)
      it.textContent = text
      it.className = kind
      return it
    }
    const button = (text: string, click: () => void) => {
      const b = make('button', text)
      b.onclick = click
      return b
    }
    let updates: (() => void)[] = []
    function row({ key, label, name = (choice) => choice, dot, when, close = false, angle: from = front }: Row) {
      const field = make('fieldset'), legend = make('legend', label), which = make('span')
      field.append(legend)
      if (dot) { legend.append(' ', which); field.className = 'dots' }
      for (const choice of Object.keys(key === 'cloak' ? wardrobe.cloak : choices[key])) {
        const b = button(dot ? '' : name(choice), () => {
          Object.assign(draft, { [key]: choice })
          angle = key === 'hairstyle' && (choice === 'Tail' || choice === 'Tied') ? -2.2 : key === 'cloak' && choice === 'None' ? front : from
          closeUp = close
          refresh()
        })
        if (dot) { b.setAttribute('aria-label', name(choice)); b.title = name(choice) }
        updates.push(() => {
          const on = choice === draft[key], colour = dot?.(choice, draft)
          b.setAttribute('aria-pressed', String(on))
          b.classList.toggle('made', !!dot && !colour)
          if (colour) b.style.setProperty('--dot', colour)
          if (dot && on) which.textContent = name(choice)
        })
        field.append(b)
      }
      if (when) updates.push(() => { field.hidden = !when(draft) })
      return field
    }
    const layout = make('div', '', 'appearance'), controls = make('div'), rows = make('div', '', 'rows'), tabs = make('div', '', 'pages')
    const buttons = (Object.keys(pages) as Page[]).map((page) => button(page, () => show(page)))
    const show = (page: Page) => {
      updates = []
      rows.replaceChildren(...pages[page].map(row))
      if (page === 'Clothes' && cloaked) rows.append(make('small', 'You wear the wool cloak over these.'))
      for (const tab of buttons) tab.setAttribute('aria-pressed', String(tab.textContent === page))
      closeUp = page !== 'Clothes'
      angle = front
      refresh()
    }
    tabs.append(make('h2', 'Traveller'), ...buttons)
    const actions = make('div', '', 'actions')
    actions.append(button('Reset', () => {
      Object.assign(draft, original)
      closeUp = false
      angle = front
      refresh()
    }),
      button('Cancel', back), button('Apply', () => {
        saved = { ...draft }
        save()
        back()
      }))
    controls.append(tabs, rows, actions)
    const figure = make('div', '', 'appearance-preview')
    const zoom = button('Portrait', () => { closeUp = !closeUp; refresh() })
    view.canvas.setAttribute('aria-label', 'Traveller preview')
    figure.append(view.canvas, button('Turn left', () => { angle -= .65; draw() }), zoom,
      button('Turn right', () => { angle += .65; draw() }))
    layout.append(figure, controls)
    panel.replaceChildren(layout)
    function refresh() {
      updates.forEach(update => update())
      zoom.textContent = closeUp ? 'Full view' : 'Portrait'
      draw()
    }
    show(first)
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
