// The map (M): a sheet you drag about and zoom, from the houses of a village
// out to the whole country, and the chart of the known world behind it. The
// sheet itself is painted by ui/map/; here are the panel round it, the hands
// on it, and what it says beside it.
import './ledger.css'
import './map/map.css'
import { within, type CountryId, type Roof, type Sign, type Stream } from './map/country.ts'
import { between, type Area } from './map/field.ts'
import { barScale, border, compass, frame, north } from './map/frame.ts'
import { legend } from './map/legend.ts'
import type { Box } from './map/lettering.ts'
import { drawMarks, type Live, type MapPerson, type RoadMark } from './map/marks.ts'
import { Painter, type Source } from './map/painter.ts'
import { small, type Put, type Sides } from './map/places.ts'
import type { View } from './map/sheet.ts'
import { loadLettering } from './map/type/load.ts'
import { bearingTo, cardinal, distanceLabel, toggleMarker, type Spot } from './navigation.ts'

export type { MapPerson, RoadMark }

/** People on the sheet, the first day's step, and whom the compass follows. */
export interface MapPeople {
  list(): MapPerson[]
  goal(): { x: number; z: number; label: string } | undefined
  following(): string | undefined
  follow(id: string | undefined): void
}

/** One of the charts in the panel. */
export interface Chart extends Source {
  name: string
  /** The country it is of; the chart of the world has none. */
  country?: CountryId
  signs: readonly Sign[]
  streams: readonly Stream[]
  roofs: readonly Roof[]
  /** The village one arrives in, and the part of the country one gets about in. */
  home?: { name: string; area: Area }
  lived: Area
  /** What the bar scale says of a length; metres if left out. */
  length?(units: number): string
  /** The country a tap on the chart opens. */
  opens?(x: number, z: number): CountryId | undefined
}

export interface MapOptions {
  /** The charts there are of these lands; made when first looked at. */
  chart(id: CountryId | 'world'): Chart
  /** The country the player is in, and those there are charts of. */
  where(): CountryId
  charted(): readonly CountryId[]
  canOpen(): boolean
  clearInput(): void
  markers: { get(): Spot[]; set(list: Spot[]): void }
  /** The day's business: your holding, and where something is to be done. */
  spots(): Pick<Live, 'errands' | 'own'>
  /** Lines beside the sheet about what is under way. */
  notes(): string[]
  traffic(): RoadMark[]
  people: MapPeople
}

const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
const closest = 15
/** Closer than this the sheet shows a village, and is called after it. */
const village = 2.4
const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">${path}</svg>`

export function localMap(options: MapOptions) {
  const { markers, people } = options
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, ...inside: (Node | string)[]) => {
    const made = document.createElement(tag)
    if (name) made.className = name
    made.append(...inside)
    return made
  }
  const button = (text: string, act: () => void, name = '') => {
    const made = element('button', name, text)
    made.type = 'button'
    made.onclick = act
    return made
  }
  const panel = element('section', 'ledger')
  panel.id = 'local-map'
  panel.hidden = true
  const tabs = element('nav', 'map-tabs')
  tabs.setAttribute('aria-label', 'Charts')
  const canvas = document.createElement('canvas')
  const readout = element('p', 'map-readout')
  readout.setAttribute('aria-hidden', 'true')
  const tools = element('div', 'map-tools')
  for (const [label, path, act] of [
    ['Zoom in', '<path d="M12 5v14M5 12h14"/>', () => zoom(1.7)],
    ['Zoom out', '<path d="M5 12h14"/>', () => zoom(1 / 1.7)],
    ['Centre on me', '<circle cx="12" cy="12" r="5"/><path d="M12 2.5V7M12 17v4.500M2.500 12H7M17 12h4.500"/>', () => home()],
  ] as const) {
    const tool = button('', act)
    tool.innerHTML = icon(path)
    tool.title = label
    tool.setAttribute('aria-label', label)
    tools.append(tool)
  }
  const sheet = element('div', 'map-sheet', canvas, readout)
  // The scale and the buttons: over a corner each of a large sheet, and on a
  // phone in a row of their own under it.
  const length = element('span', ''), bar = document.createElement('i')
  const ruler = element('p', 'map-scale', length, bar)
  const foot = element('div', 'map-foot', ruler, tools)
  const title = document.createElement('h2')
  // The same people as buttons: follow one on the compass without aiming a tap.
  // While the list is open, they are all shown on the sheet as well.
  const crowd = element('div', 'map-people')
  crowd.setAttribute('role', 'group')
  crowd.setAttribute('aria-label', 'Follow on the compass')
  crowd.hidden = true
  const status = element('p', 'map-notes')
  const close = button('Close map (M)', closeMap, 'map-close')
  panel.append(tabs, sheet, foot, element('div', 'map-side', title, element('div', 'map-text', status, crowd, legend()), close))
  document.body.append(panel)
  const ctx = canvas.getContext('2d')!

  const painters = new Map<string, Painter>()
  let chart = options.chart(options.where())
  let painter: Painter
  let view: View = { x: 0, z: 0, scale: 1 }
  let flight: { from: View; to: View; start: number } | undefined
  let w = 1, h = 1, dpr = 1
  let at = { x: 0, z: 0, yaw: 0 }
  let selection = ''
  let stale = true
  let drawnAt = 0, tickAt = 0
  let hover: { x: number; y: number } | undefined
  let shown: { people: { id: string; x: number; y: number }[]; places: Put[] } = { people: [], places: [] }
  const sides: Sides = new Map()
  let lids: Box[] = [], lidKey = ''
  const here = () => chart.country === options.where()

  // The view: kept on the sheet and never farther out than fills the window.
  const farthest = () => Math.max(w / (chart.bounds.x1 - chart.bounds.x0), h / (chart.bounds.z1 - chart.bounds.z0))
  function held({ x, z, scale }: View): View {
    const s = clamp(scale, farthest(), chart.country ? closest : farthest() * 5), { x0, x1, z0, z1 } = chart.bounds
    return { x: clamp(x, x0 + w / 2 / s, Math.max(x0 + w / 2 / s, x1 - w / 2 / s)), z: clamp(z, z0 + h / 2 / s, Math.max(z0 + h / 2 / s, z1 - h / 2 / s)), scale: s }
  }
  function turn(to: View) {
    view = held(to)
    painter.look(view, w, h, dpr)
    stale = true
  }
  function fly(to: View) {
    to = held(to)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return turn(to)
    flight = { from: view, to, start: performance.now() }
  }
  function zoom(by: number, px = w / 2, py = h / 2, quick = false) {
    const from = flight?.to ?? view, scale = held({ ...from, scale: from.scale * by }).scale, k = 1 / from.scale - 1 / scale
    const to = { x: from.x + (px - w / 2) * k, z: from.z + (py - h / 2) * k, scale }
    if (quick) {
      flight = undefined
      turn(to)
    } else fly(to)
  }
  const fit = ({ x0, x1, z0, z1 }: Area): View =>
    ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, scale: Math.min((w - 2 * border(w, h)) / (x1 - x0), (h - 2 * border(w, h)) / (z1 - z0)) })

  function open(id: CountryId | 'world', first: View | 'home' | 'lived', quick = true) {
    const next = options.chart(id)
    const same = next === chart && painters.has(id)
    if (!same) {
      flight = undefined
      painters.get(chart.id)?.rest()
      chart = next
      painter = painters.get(id) ?? new Painter(chart)
      painters.set(id, painter)
    }
    selection = ''
    const to = typeof first === 'object' ? first : fit((first === 'home' && chart.home?.area) || chart.lived)
    if (same && !quick) fly(to)
    else turn(to)
    fillTabs()
  }
  /** The village if you are in one, or else the country round you. */
  function whereYouAre(): View {
    if (chart.home && within(chart.home.area, at.x, at.z, 12)) return fit(chart.home.area)
    const town = chart.signs.find((s) => s.kind === 'town' && Math.hypot(s.x - at.x, s.z - at.z) < 110)
    if (!town) return { x: at.x, z: at.z, scale: clamp(fit(chart.lived).scale * 1.5, 0.3, 1.2) }
    const close = chart.home ? fit(chart.home.area).scale : 5
    return { x: (town.x + at.x) / 2, z: (town.z + at.z) / 2, scale: close }
  }
  function home() {
    if (!here()) open(options.where(), 'home')
    const to = whereYouAre()
    fly({ x: at.x, z: at.z, scale: Math.max(view.scale, to.scale) })
  }

  const nearestTown = () => {
    if (view.scale < village) return
    let best: Sign | undefined, least = 150
    for (const s of chart.signs) {
      const d = s.kind === 'town' ? Math.hypot(s.x - view.x, s.z - view.z) : Infinity
      if (d < least) [best, least] = [s, d]
    }
    return best
  }
  const nameOf = () => nearestTown()?.name ?? chart.name
  let tabKey = ''
  function fillTabs() {
    const name = nameOf(), now = options.where(), current = options.chart(now)
    const list: [string, () => void][] = []
    if (current.home) list.push([current.home.name, () => open(now, 'home', false)])
    for (const id of new Set([now, ...options.charted()])) list.push([options.chart(id).name, () => open(id, 'lived', false)])
    list.push([options.chart('world').name, () => open('world', 'lived', false)])
    const active = list.some(([n]) => n === name) ? name : chart.name
    const key = list.map(([n]) => n).join('|') + '>' + active
    title.textContent = name
    panel.setAttribute('aria-label', 'Map of ' + (chart.country ? name : 'the known world'))
    if (key === tabKey) return
    const round = nearestTown() ?? chart.signs[0]
    canvas.setAttribute('aria-label', [name, ...chart.signs.filter((s) => !round || view.scale < village || Math.hypot(s.x - round.x, s.z - round.z) < 150).map((s) => s.name)].join(', '))
    canvas.setAttribute('role', 'img')
    tabKey = key
    const focused = tabs.contains(document.activeElement)
    tabs.replaceChildren(...list.map(([n, act]) => {
      const tab = button('', act), [the, world] = n.split(' known ')
      // Four names share the width of a phone if "The known world" gives way.
      tab.append(...(world ? [the + ' ', element('span', '', 'known '), world] : [n]))
      tab.setAttribute('aria-pressed', String(n === active))
      return tab
    }))
    const shown = tabs.querySelector<HTMLElement>('[aria-pressed=true]')
    shown?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    if (focused) shown?.focus()
  }

  // What is written beside the sheet.
  let crowdKey = ''
  function fillCrowd(list: MapPerson[], following: string | undefined) {
    const key = list.map((p) => p.id + p.met).join() + '|' + following
    if (key === crowdKey) return
    crowdKey = key
    crowd.hidden = !list.length
    const directory = document.createElement('details')
    directory.open = crowd.querySelector('details')?.open ?? !matchMedia('(max-width: 760px), (max-height: 520px)').matches
    directory.ontoggle = () => (stale = true)
    const heading = document.createElement('summary')
    heading.textContent = 'Follow on compass'
    const names = element('div', 'map-names')
    directory.append(heading, names)
    crowd.replaceChildren(directory)
    names.append(...list.map((p) => {
      const name = button(p.name, () => {
        people.follow(people.following() === p.id ? undefined : p.id)
        draw()
      }, p.met ? 'met' : 'heard')
      name.setAttribute('aria-pressed', String(p.id === following))
      return name
    }))
  }
  let said = ''
  function write(list: MapPerson[], goal: ReturnType<MapPeople['goal']>) {
    const target = list.find((p) => p.id === people.following())
    const lines = (chart.country ? [
      selection,
      ...(here() ? options.notes() : []),
      goal ? `Red ring · ${goal.label}: your next step.` : '',
      target ? `Following ${target.name}. ${distanceLabel(Math.hypot(target.x - at.x, target.z - at.z))} away.` : '',
      here() && !list.length ? 'Ask anyone “Who else should I know here?” and the people they name appear here.' : '',
    ] : [
      selection,
      'The lands as the shipmasters tell of them. No two of them agree on the edges.',
      'Tap a country you have a chart of to open it.',
    ]).filter(Boolean)
    if (lines.join() === said) return
    said = lines.join()
    status.replaceChildren(...lines.map((line) => element('span', '', line + ' ')))
  }

  function measure() {
    w = sheet.clientWidth || 1
    h = sheet.clientHeight || 1
    // The interface size scales the whole panel; the canvas stays sharp.
    const grown = sheet.getBoundingClientRect().width / w || 1
    dpr = clamp((window.devicePixelRatio || 1) * grown, 1, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    lidKey = ''
  }
  /** Sets the bar scale; and where it and the buttons lie over the sheet. */
  function covers() {
    const { text, wide } = barScale(view.scale, small(w, h) ? 90 : 150, chart.length), key = text + Math.round(wide)
    if (key === lidKey) return lids
    lidKey = key
    length.textContent = text
    bar.style.width = `${Math.round(wide)}px`
    const box = canvas.getBoundingClientRect(), k = w / (box.width || 1)
    lids = [ruler, tools].map((part) => {
      const b = part.getBoundingClientRect()
      return { x: (b.left - box.left) * k - 4, y: (b.top - box.top) * k - 4, w: b.width * k + 8, h: b.height * k + 8 }
    }).filter((b) => b.y < h)
    return lids
  }
  function draw() {
    stale = false
    drawnAt = performance.now()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#e6d5aa'
    ctx.fillRect(0, 0, w, h)
    ctx.lineJoin = 'round'
    painter.draw(ctx)
    const mine = here(), list = mine ? people.list() : [], goal = mine ? people.goal() : undefined
    const edge = border(w, h), tiny = small(w, h), r = tiny ? 0 : 27
    const corner = tiny ? { x: w - edge - 40, y: edge, w: 40, h: 40 } : { x: w - edge - r * 3.2, y: edge, w: r * 3.2, h: r * 3.2 }
    shown = drawMarks(ctx, view, w, h, painter.sheet, chart, [...covers(), ...(chart.country ? [corner] : [])], sides, {
      you: mine ? at : undefined, people: list, crowd: crowd.querySelector('details')?.open === true, following: people.following(), goal,
      markers: mine ? markers.get() : [], traffic: mine ? options.traffic() : [],
      ...(mine ? options.spots() : { errands: [], own: [] }),
    })
    frame(ctx, view, w, h)
    if (chart.country && tiny) north(ctx, w - edge - 22, edge + 22)
    else if (chart.country) compass(ctx, w - edge - r * 1.7, edge + r * 1.7, r)
    fillCrowd(list, people.following())
    write(list, goal)
    fillTabs()
    read()
  }
  /** The height under the pointer, and how far off it is. */
  function read() {
    const ground = painter.sheet?.ground
    readout.hidden = !hover || !ground || !chart.country
    if (!hover || !ground) return
    const x = view.x + (hover.x - w / 2) / view.scale, z = view.z + (hover.y - h / 2) / view.scale, y = between(ground, x, z)
    const far = Math.hypot(x - at.x, z - at.z)
    readout.textContent = (y < 0 ? `${(-y / 1.88).toFixed(y < -1.88 ? 0 : 1)} fathoms deep` : `${Math.round(y)} m above the sea`) +
      (here() && far > 3 ? ` · ${distanceLabel(far)} ${cardinal(bearingTo(at, { x, z }))} of you` : '')
  }

  // Hands on the sheet: one finger or the mouse moves it, two zoom it.
  const fingers = new Map<number, { x: number; y: number }>()
  let dragged = false
  const point = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect()
    return { x: ((event.clientX - box.left) * w) / box.width, y: ((event.clientY - box.top) * h) / box.height }
  }
  let grip = { x: 0, y: 0 }
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return
    canvas.setPointerCapture(event.pointerId)
    grip = point(event)
    if (!fingers.size) dragged = false
    fingers.set(event.pointerId, grip)
  })
  canvas.addEventListener('pointermove', (event) => {
    const to = point(event), from = fingers.get(event.pointerId)
    hover = event.pointerType === 'mouse' ? to : undefined
    if (!from) return read()
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
    if (other) {
      const before = Math.hypot(from.x - other.x, from.y - other.y), after = Math.hypot(to.x - other.x, to.y - other.y)
      const mx = (to.x + other.x) / 2, my = (to.y + other.y) / 2
      turn({ ...view, x: view.x - (to.x - from.x) / 2 / view.scale, z: view.z - (to.y - from.y) / 2 / view.scale })
      if (before > 10 && after > 10) zoom(after / before, mx, my, true)
      dragged = true
    } else if (dragged || Math.hypot(to.x - grip.x, to.y - grip.y) > (event.pointerType === 'mouse' ? 4 : 9)) {
      flight = undefined
      const last = dragged ? from : grip
      turn({ ...view, x: view.x - (to.x - last.x) / view.scale, z: view.z - (to.y - last.y) / view.scale })
      dragged = true
      canvas.classList.add('held')
    }
    fingers.set(event.pointerId, to)
  })
  const lift = (event: PointerEvent) => {
    fingers.delete(event.pointerId)
    if (!fingers.size) canvas.classList.remove('held')
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  canvas.addEventListener('pointerleave', () => {
    hover = undefined
    read()
  })
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault()
    const to = point(event), lines = event.deltaMode === 1 ? 30 : 1
    zoom(Math.exp(-clamp(event.deltaY * lines, -240, 240) * 0.0022), to.x, to.y, true)
  }, { passive: false })

  // A tap sets a marker there, or takes away the one it hits; on a place with
  // a sign of its own, the marker goes to the place.
  canvas.addEventListener('click', (event) => {
    if (dragged) return
    const { x: px, y: py } = point(event)
    const spot = { x: view.x + (px - w / 2) / view.scale, z: view.z + (py - h / 2) / view.scale }
    if (!chart.country) {
      const country = chart.opens?.(spot.x, spot.z)
      if (country && (country === options.where() || options.charted().includes(country))) open(country, 'lived')
      else if (country) selection = 'There is no chart of that country in Ravnhavn. You would have to go and see.'
      return draw()
    }
    if (!here()) return
    const hit = shown.people.find((d) => Math.hypot(d.x - px, d.y - py) < 14)
    if (hit) {
      people.follow(people.following() === hit.id ? undefined : hit.id)
      return draw()
    }
    const reach = 15 / view.scale
    let place: Sign | undefined, least = reach
    for (const { sign } of shown.places) {
      const d = Math.hypot(sign.x - spot.x, sign.z - spot.z)
      if (d < least) [place, least] = [sign, d]
    }
    const result = toggleMarker(markers.get(), place ? { x: place.x, z: place.z } : spot, Math.max(2.2, reach))
    selection = (place?.name ?? 'Waypoint') + (result.change === 'added' ? ' marked.' : ' removed.')
    markers.set(result.list)
    draw()
  })

  function closeMap() {
    panel.hidden = true
    fingers.clear()
    hover = undefined
    flight = undefined
    for (const [id, p] of painters) p.rest(id !== chart.id)
    options.clearInput()
  }
  const keys: Record<string, () => void> = {
    ArrowLeft: () => fly({ ...view, x: view.x - (w * 0.25) / view.scale }),
    ArrowRight: () => fly({ ...view, x: view.x + (w * 0.25) / view.scale }),
    ArrowUp: () => fly({ ...view, z: view.z - (h * 0.25) / view.scale }),
    ArrowDown: () => fly({ ...view, z: view.z + (h * 0.25) / view.scale }),
    '+': () => zoom(1.5), '=': () => zoom(1.5), '-': () => zoom(1 / 1.5), Home: home,
  }
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
      if (!panel.hidden && keys[event.key]) keys[event.key]!()
      else if (event.repeat) return
      else if (event.code === 'KeyM' && panel.hidden && options.canOpen()) {
        panel.hidden = false
        options.clearInput()
        measure()
        loadLettering(() => {
          for (const p of painters.values()) p.refresh()
          stale = true
        })
        open(options.where(), 'home')
        turn(whereYouAre())
        draw()
        close.focus()
      } else if (!panel.hidden && (event.code === 'KeyM' || event.code === 'Escape')) closeMap()
      else if (panel.hidden || !/^Key[WASDQEGCTRHIFV]$/.test(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )
  new ResizeObserver(() => {
    if (panel.hidden || (sheet.clientWidth === w && sheet.clientHeight === h)) return
    measure()
    turn(view)
    draw()
  }).observe(sheet)

  return {
    get active() {
      return !panel.hidden
    },
    /** Once a frame. */
    update(position: { x: number; z: number; yaw?: number }) {
      at = { x: position.x, z: position.z, yaw: position.yaw ?? at.yaw }
      if (panel.hidden) return
      const now = performance.now(), frameTime = now - tickAt
      tickAt = now
      if (flight) {
        const { from, to, start } = flight, t = clamp((now - start) / 420, 0, 1), eased = t * t * (3 - 2 * t)
        const scale = Math.exp(Math.log(from.scale) * (1 - eased) + Math.log(to.scale) * eased)
        // A zoom keeps the point it is about in place; a move goes straight.
        const k = Math.abs(from.scale / to.scale - 1) > 1e-3 ? (1 / scale - 1 / to.scale) / (1 / from.scale - 1 / to.scale) : 1 - eased
        if (t === 1) flight = undefined
        turn(t === 1 ? to : { x: to.x + (from.x - to.x) * k, z: to.z + (from.z - to.z) * k, scale })
      }
      // A little at a time under the hand; more while it only has to appear.
      const busy = painter.step(clamp(frameTime * 0.4, fingers.size || flight ? 6 : 20, 220))
      if (stale || busy || now - drawnAt > 500) draw()
    },
  }
}
