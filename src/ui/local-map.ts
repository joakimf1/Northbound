import { type RoadMark, chart, chartSpot, compassRose, offChart } from './fjord-chart.ts'
import './ledger.css'
import { fishingGround, mooring } from '../seafaring/fishing.ts'
import { barleyPlot, house, shed } from '../world/homestead-layout.ts'
import { ownHolding } from '../world/holding-state.ts'
import { creek, trail, type Land } from '../world/cove.ts'
import { dwellings, fields, lanes } from '../world/ravnhavn-layout.ts'
import { hall, hallLane } from '../world/hall-layout.ts'
import { archeryRange, coastPath, fallsLedge, mound } from '../world/routes.ts'
import { farmHome } from '../world/market-day.ts'
import { deliveryId } from '../npc/market-job.ts'
import type { Standing } from '../npc/standing.ts'
import { distanceLabel, toggleMarker, type Spot } from './navigation.ts'

/** A resident the player has met or heard of, where they are now. */
export interface MapPerson {
  id: string
  name: string
  x: number
  z: number
  /** Spoken to; otherwise only heard of (src/npc/whereabouts.ts). */
  met: boolean
  indoors?: boolean
}

/** People on the sheet, the first day's step, and whom the compass follows. */
export interface MapPeople {
  list(): MapPerson[]
  goal(): { x: number; z: number; label: string } | undefined
  following(): string | undefined
  follow(id: string | undefined): void
}

/** Named places on the sheet: where, and which side of the mark the name goes. */
export const places: readonly (readonly [x: number, z: number, name: string, side: 'left' | 'right' | 'above'])[] = [
  [mooring.x, mooring.z, 'Skiff', 'right'],
  [0, 2, 'Pier', 'left'],
  [fishingGround.x, fishingGround.z, 'Cod grounds', 'right'],
  [4.85, 5.5, 'Boatyard', 'left'],
  [-14.2, 19.5, 'Smithy', 'right'],
  [3.6, 14, 'Market', 'right'],
  [-1.6, 20.2, 'Gathering place', 'left'],
  [hall.x, hall.z - hall.d / 2 - 1.5, 'Longhouse', 'right'],
  [archeryRange.mark.x, archeryRange.mark.z, 'Archery range', 'above'],
  [farmHome.x, farmHome.z, 'Sigrid’s farm', 'right'],
]

export function localMap(
  land: Land,
  standing: Standing,
  canOpen: () => boolean,
  clearInput: () => void,
  plotStatus?: () => string,
  markers?: { get(): Spot[]; set(list: Spot[]): void },
  notes?: () => string[],
  traffic?: () => RoadMark[],
  people?: MapPeople,
) {
  const panel = document.createElement('section')
  panel.id = 'local-map'
  panel.className = 'ledger'
  panel.setAttribute('aria-label', 'Map of Ravnhavn')
  panel.hidden = true
  const title = document.createElement('h2')
  const tab = document.createElement('button')
  tab.className = 'chart-tab'
  const zoom = document.createElement('button')
  zoom.className = 'chart-tab'
  zoom.hidden = true
  let wide = false
  zoom.onclick = () => { wide = !wide; draw() }
  let region = false
  let chartTime = 0
  let selection = ''
  tab.onclick = () => { region = !region; selection = ''; draw() }
  title.textContent = 'Ravnhavn'
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = 'Close map (M)'
  const canvas = document.createElement('canvas')
  canvas.width = 630
  canvas.height = 570
  canvas.setAttribute(
    'aria-label',
    'Ravnhavn local map: ' + places.map(([, , name]) => name).join(', '),
  )
  const status = document.createElement('p')
  // The same people as buttons: follow one on the compass without aiming a tap.
  const crowd = document.createElement('div')
  crowd.className = 'map-people'
  crowd.setAttribute('role', 'group')
  crowd.setAttribute('aria-label', 'Follow on the compass')
  crowd.hidden = true
  panel.append(tab, zoom, title, canvas, crowd, status, close)
  document.body.append(panel)
  const ctx = canvas.getContext('2d')!
  const paper = document.createElement('canvas')
  paper.width = canvas.width
  paper.height = canvas.height
  const ink = paper.getContext('2d')!
  const mapX = (x: number) => 315 - x * 10
  const mapY = (z: number) => 450 - z * 6
  function line(
    points: readonly (readonly [number, number])[],
    color: string,
    width: number,
  ) {
    ink.beginPath()
    ink.strokeStyle = color
    ink.lineWidth = width
    ink.lineJoin = 'round'
    ink.lineCap = 'round'
    points.forEach(([x, z], i) =>
      i ? ink.lineTo(mapX(x), mapY(z)) : ink.moveTo(mapX(x), mapY(z)),
    )
    ink.stroke()
  }

  type Box = { x: number; y: number; w: number; h: number }
  const placeBoxes: Box[] = []
  const overlaps = (a: Box, b: Box) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  function drawTerrain() {
    for (let py = 0; py < paper.height; py += 3)
      for (let px = 0; px < paper.width; px += 3) {
        const x = (315 - px) / 10,
          z = (450 - py) / 6
        const height = land.height(x, z)
        const slope = land.height(x - 1, z + 0.8) - height
        const grain =
          2 * Math.sin(px * 0.39 + py * 0.58) +
          3 * Math.cos(px * 0.14 - py * 0.29)
        const shade = Math.min(21, Math.max(-25, slope * 17)) + grain
        const contour = height > 0 && height % 2 < 0.16 ? -13 : 0
        ink.fillStyle =
          height < 0
            ? `rgb(${114 + shade},${146 + shade},${142 + shade})`
            : `rgb(${219 + shade + contour},${203 + shade + contour},${157 + shade + contour})`
        ink.fillRect(px, py, 3, 3)
      }
    line(
      Array.from({ length: 73 }, (_, z) => [creek(z), z]),
      '#6d9694',
      10,
    )
    line(
      Array.from({ length: 73 }, (_, z) => [trail(z), z]),
      '#a67b51',
      6,
    )
    for (const lane of lanes) line(lane, '#a67b51', 6)
    line(hallLane, '#a67b51', 6)
    line(coastPath, '#a67b51', 5)
    line(
      [
        [0, -5.7],
        [0, 4],
      ],
      '#5a3a26',
      12,
    )
    for (const parcel of [
      ...dwellings,
      barleyPlot,
      ...fields,
      { ...house, style: 'wood' },
      { ...shed, style: 'wood' },
      { ...hall, style: 'wood' },
    ]) {
      ink.fillStyle = 'style' in parcel ? '#634437' : '#827a4d'
      ink.fillRect(
        mapX(parcel.x + parcel.w / 2),
        mapY(parcel.z + parcel.d / 2),
        parcel.w * 10,
        parcel.d * 6,
      )
    }
    ink.font = 'bold 20px Georgia'
    ink.fillStyle = '#392c20'
    ink.textBaseline = 'middle'
    ink.fillText('↑ Inland', 24, 31)
    compassRose(ink, 62, 92)
    for (const [x, z, name, side] of places) {
      ink.fillStyle = '#694226'
      ink.fillRect(mapX(x) - 4, mapY(z) - 4, 8, 8)
      ink.textAlign = side === 'left' ? 'right' : side === 'above' ? 'center' : 'left'
      const tx = mapX(x) + (side === 'left' ? -12 : side === 'above' ? 0 : 12),
        ty = mapY(z) + (side === 'above' ? -18 : 0)
      const w = ink.measureText(name).width
      const left = side === 'left' ? tx - w : side === 'above' ? tx - w / 2 : tx
      placeBoxes.push({ x: left, y: ty - 11, w, h: 22 }, { x: mapX(x) - 5, y: mapY(z) - 5, w: 10, h: 10 })
      ink.lineWidth = 4
      ink.strokeStyle = '#e4d2a0'
      ink.strokeText(name, tx, ty)
      ink.fillStyle = '#33251d'
      ink.fillText(name, tx, ty)
    }
    ink.textAlign = 'left'
  }
  let ready = false
  let at = { x: 0, z: 0 }
  let lastPlotStatus = ''
  const closeMap = () => {
    panel.hidden = true
    clearInput()
  }
  close.onclick = closeMap
  // Places beyond the sheet: an arrow on the edge pointing at each, with the
  // distance to it from where you stand.
  function beyond() {
    ctx.font = 'bold 20px Georgia'
    ctx.textBaseline = 'middle'
    for (const [x, z, name] of [
      [mound.x, mound.z, 'Burial mound'],
      [fallsLedge.x, fallsLedge.z, 'Falls ledge'],
    ] as const) {
      const px = mapX(x),
        py = mapY(z)
      const ex = Math.min(canvas.width - 22, Math.max(22, px)),
        ey = Math.min(canvas.height - 22, Math.max(22, py))
      const angle = Math.atan2(py - ey, px - ex)
      ctx.save()
      ctx.translate(ex, ey)
      ctx.rotate(angle)
      ctx.fillStyle = '#694226'
      ctx.beginPath()
      ctx.moveTo(12, 0)
      ctx.lineTo(-6, -8)
      ctx.lineTo(-6, 8)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
      const left = ex > canvas.width / 2
      ctx.textAlign = left ? 'right' : 'left'
      const tx = ex + (left ? -16 : 16),
        ty = ey + (ey < 40 ? 22 : 0)
      const label = `${name} · ${distanceLabel(Math.hypot(x - at.x, z - at.z))}`
      ctx.lineWidth = 4
      ctx.strokeStyle = '#e4d2a0'
      ctx.strokeText(label, tx, ty)
      ctx.fillStyle = '#33251d'
      ctx.fillText(label, tx, ty)
      ctx.textAlign = 'left'
    }
  }
  // A tap on the sheet sets a marker there, or takes away the one it hits.
  canvas.addEventListener('click', (event) => {
    if (!markers) return
    const box = canvas.getBoundingClientRect()
    const px = ((event.clientX - box.left) * canvas.width) / box.width,
      py = ((event.clientY - box.top) * canvas.height) / box.height
    if (region) {
      const choice = chartSpot(px,py,wide)
      const result = toggleMarker(markers.get(), {x:choice.x,z:choice.z}, 26)
      selection = ('name' in choice ? String(choice.name) : 'Waypoint') +
        (result.change==='added'?' marked.':' removed.')
      markers.set(result.list)
      draw()
      return
    }
    const hit = drawn.find((d) => Math.hypot(d.x - px, d.y - py) < 14)
    if (hit && people) {
      people.follow(people.following() === hit.id ? undefined : hit.id)
      draw()
      return
    }
    const spot = { x: (315 - px) / 10, z: (450 - py) / 6 }
    markers.set(toggleMarker(markers.get(), spot, 2.2).list)
    draw()
  })
  // Where each person was drawn, for taps.
  let drawn: { id: string; x: number; y: number }[] = []
  let peopleTime = 0
  let crowdKey = ''
  function fillCrowd(list: MapPerson[], following: string | undefined) {
    const key = list.map((p) => p.id + p.met).join() + '|' + following
    if (key === crowdKey) return
    crowdKey = key
    crowd.hidden = !list.length
    const directory = document.createElement('details')
    directory.open = crowd.querySelector('details')?.open ?? true
    const heading = document.createElement('summary')
    heading.textContent = 'Follow on compass'
    const names = document.createElement('div')
    names.className = 'map-names'
    directory.append(heading, names)
    crowd.replaceChildren(directory)
    names.append(
      ...list.map((p) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = p.name
        button.className = p.met ? 'met' : 'heard'
        button.setAttribute('aria-pressed', String(p.id === following))
        button.onclick = () => {
          people?.follow(people.following() === p.id ? undefined : p.id)
          draw()
        }
        return button
      }),
    )
  }
  // People you know, where they are now, the step under way, and whom the
  // compass follows. Anyone beyond the sheet is drawn at its edge.
  function drawPeople() {
    if (!people) return []
    const list = people.list()
    const following = people.following()
    fillCrowd(list, following)
    drawn = []
    ctx.font = 'bold 14px Georgia'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const goal = people.goal()
    const taken: Box[] = [...placeBoxes]
    // Dots first, so no name is written over anyone.
    for (const p of list) {
      const x = Math.min(canvas.width - 8, Math.max(8, mapX(p.x))),
        y = Math.min(canvas.height - 8, Math.max(8, mapY(p.z)))
      taken.push({ x: x - 7, y: y - 7, w: 14, h: 14 })
    }
    // The one followed is named first, so it always finds room.
    const order = [...list].sort((a, b) => +(b.id === following) - +(a.id === following))
    const labels = new Map<string, { x: number; y: number }>()
    for (const p of order) {
      const x = Math.min(canvas.width - 8, Math.max(8, mapX(p.x))),
        y = Math.min(canvas.height - 8, Math.max(8, mapY(p.z)))
      const label = p.indoors ? p.name + ' (indoors)' : p.name
      const w = ctx.measureText(label).width
      const spots = [
        { x: x + 9, y: y - 10 },
        { x: x + 9, y: y + 10 },
        { x: x - 9 - w, y: y - 10 },
        { x: x - 9 - w, y: y + 10 },
      ].filter((s) => s.x >= 2 && s.x + w <= canvas.width - 2)
      const free = spots.find((s) => !taken.some((t) => overlaps(t, { x: s.x, y: s.y - 8, w, h: 16 })))
      const at = free ?? (p.id === following ? spots[0] : undefined)
      if (!at) continue
      taken.push({ x: at.x, y: at.y - 8, w, h: 16 })
      labels.set(p.id, at)
    }
    for (const p of list) {
      const x = Math.min(canvas.width - 8, Math.max(8, mapX(p.x))),
        y = Math.min(canvas.height - 8, Math.max(8, mapY(p.z)))
      drawn.push({ id: p.id, x, y })
      if (p.id === following) {
        ctx.beginPath()
        ctx.arc(x, y, 11, 0, Math.PI * 2)
        ctx.strokeStyle = '#d9a23a'
        ctx.lineWidth = 3
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fillStyle = p.met ? '#7c3f2a' : '#efe2bb'
      ctx.strokeStyle = p.met ? '#fff5d9' : '#7c3f2a'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
      const at = labels.get(p.id)
      if (!at) continue
      const label = p.indoors ? p.name + ' (indoors)' : p.name
      ctx.lineWidth = 3
      ctx.strokeStyle = '#e4d2a0'
      ctx.strokeText(label, at.x, at.y)
      ctx.fillStyle = '#4a2418'
      ctx.fillText(label, at.x, at.y)
    }
    if (goal) {
      const x = Math.min(canvas.width - 16, Math.max(16, mapX(goal.x))),
        y = Math.min(canvas.height - 16, Math.max(16, mapY(goal.z)))
      ctx.beginPath()
      ctx.arc(x, y, 16, 0, Math.PI * 2)
      ctx.strokeStyle = '#b5452b'
      ctx.lineWidth = 3
      ctx.stroke()
    }
    const target = list.find((p) => p.id === following)
    return [
      goal ? `Red ring · ${goal.label}: your next step.` : '',
      list.length
        ? 'Dark dots mark people you know. Pale dots mark people you’ve heard of. Select a name to follow.'
        : 'Ask anyone “Who else should I know here?” and the people they name appear here.',
      target ? `Following ${target.name}. ${distanceLabel(Math.hypot(target.x - at.x, target.z - at.z))} away.` : '',
    ]
  }
  function draw() {
    panel.dataset.region = String(region)
    tab.textContent = region ? 'Ravnhavn' : 'Hrafnfjord · Routes'
    title.textContent = region ? 'Regional chart' : 'Ravnhavn'
    zoom.hidden = !region
    zoom.textContent = wide ? 'Routes' : '4 × 4 km'
    if (region) {
      crowd.hidden = true
      crowdKey = ''
      chartTime=performance.now()
      chart(ctx, at, markers?.get() ?? [],wide,traffic?.())
      status.textContent = selection + ' Select a stop to mark it on your compass. N at the pier for Vikstrand, or follow the falls trail inland. Brown dots are roadside stops.'
      lastPlotStatus=plotStatus?.()??''
      return
    }
    if (!ready) {
      drawTerrain()
      ready = true
    }
    ctx.drawImage(paper, 0, 0)
    beyond()
    function marker(x: number, z: number, color: string, radius: number) {
      ctx.beginPath()
      ctx.arc(mapX(x), mapY(z), radius, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.strokeStyle = '#fff5d9'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
    }
    const active = standing.quest(deliveryId) === 'active'
    if (active) marker(3.6, 14, '#a54729', 9)
    const ownsPlot = standing.has(ownHolding)
    lastPlotStatus = ownsPlot ? (plotStatus?.() ?? '') : ''
    if (ownsPlot) {
      marker(house.x, house.z, '#4e6842', 7)
      marker(barleyPlot.x, barleyPlot.z, '#997235', 6)
      ctx.font = 'bold 17px Georgia'
      ctx.fillStyle = '#33251d'
      ctx.fillText('Your smallholding', mapX(house.x) + 11, mapY(house.z) + 5)
    }
    // Your own markers: gold diamonds, numbered in the order they were set.
    ctx.font = 'bold 13px Georgia'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    markers?.get().forEach((m, i) => {
      const x = mapX(m.x),
        y = mapY(m.z)
      ctx.beginPath()
      ctx.moveTo(x, y - 12)
      ctx.lineTo(x + 9, y)
      ctx.lineTo(x, y + 12)
      ctx.lineTo(x - 9, y)
      ctx.closePath()
      ctx.fillStyle = '#e8b84c'
      ctx.strokeStyle = '#33251d'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#33251d'
      ctx.fillText(String(i + 1), x, y + 1)
    })
    ctx.textAlign = 'left'
    peopleTime = performance.now()
    const about = drawPeople()
    const inside =
      mapX(at.x) > 10 && mapX(at.x) < 620 && mapY(at.z) > 10 && mapY(at.z) < 560
    if (inside) marker(at.x, at.z, '#234c56', 6)
    status.textContent = [
      active
        ? 'Barley delivery · Take the basket to Asmund at the market.'
        : 'Blue marker · Your position.',
      lastPlotStatus ? 'Barley plot · ' + lastPlotStatus + '.' : '',
      ...(notes?.() ?? []),
      ...(about ?? []),
      inside ? '' : 'You are outside the local map.',
      markers ? 'Tap the map to set a marker, tap a marker to take it away.' : '',
    ]
      .filter(Boolean)
      .join(' ')
  }
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      )
        return
      if (event.code === 'KeyM' && panel.hidden && canOpen()) {
        wide = offChart(at)
        region = Math.abs(at.x)>140 || Math.abs(at.z)>140
        selection = ''
        panel.hidden = false
        clearInput()
        draw()
        close.focus()
      } else if (
        !panel.hidden &&
        (event.code === 'KeyM' || event.code === 'Escape')
      )
        closeMap()
      else if (panel.hidden || !/^Key[WASDQEGCTRHIFV]$/.test(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    },
    { capture: true },
  )
  return {
    get active() {
      return !panel.hidden
    },
    update(position: { x: number; z: number }) {
      at = position
      if (!panel.hidden && region && traffic && performance.now()-chartTime>1000) draw()
      if (!panel.hidden && !region && people && performance.now() - peopleTime > 500) draw()
      if (
        !panel.hidden &&
        standing.has(ownHolding) &&
        (plotStatus?.() ?? '') !== lastPlotStatus
      )
        draw()
    },
  }
}
