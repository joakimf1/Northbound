import { type RoadMark, chart, chartSpot, offChart } from './fjord-chart.ts'
import './ledger.css'
import { fishingGround, mooring } from '../seafaring/fishing.ts'
import { barleyPlot, house, shed } from '../world/homestead-layout.ts'
import { ownHolding } from '../world/holding-state.ts'
import { creek, trail, type Land } from '../world/cove.ts'
import { dwellings, fields, lanes } from '../world/ravnhavn-layout.ts'
import { hall, hallLane } from '../world/hall-layout.ts'
import { coastPath, fallsLedge, mound } from '../world/routes.ts'
import { farmHome } from '../world/market-day.ts'
import { deliveryId } from '../npc/market-job.ts'
import type { Standing } from '../npc/standing.ts'
import { distanceLabel, toggleMarker, type Spot } from './navigation.ts'

export function localMap(
  land: Land,
  standing: Standing,
  canOpen: () => boolean,
  clearInput: () => void,
  plotStatus?: () => string,
  markers?: { get(): Spot[]; set(list: Spot[]): void },
  notes?: () => string[],
  traffic?: () => RoadMark[],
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
    'Ravnhavn local map: pier, skiff, cod grounds, smithy, market and Sigrid’s farm',
  )
  const status = document.createElement('p')
  panel.append(tab, zoom, title, canvas, status, close)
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
    for (const [x, z, name] of [
      [mooring.x, mooring.z, 'Skiff'],
      [fishingGround.x, fishingGround.z, 'Cod grounds'],
      [-14.2, 19.5, 'Smithy'],
      [3.6, 14, 'Market'],
      [hall.x, hall.z - hall.d / 2 - 1.5, 'Longhouse'],
      [farmHome.x, farmHome.z, 'Sigrid’s farm'],
    ] as const) {
      ink.fillStyle = '#694226'
      ink.fillRect(mapX(x) - 4, mapY(z) - 4, 8, 8)
      ink.lineWidth = 4
      ink.strokeStyle = '#e4d2a0'
      ink.strokeText(name, mapX(x) + 12, mapY(z))
      ink.fillStyle = '#33251d'
      ink.fillText(name, mapX(x) + 12, mapY(z))
    }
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
    const spot = { x: (315 - px) / 10, z: (450 - py) / 6 }
    markers.set(toggleMarker(markers.get(), spot, 2.2).list)
    draw()
  })
  function draw() {
    panel.dataset.region = String(region)
    tab.textContent = region ? 'Ravnhavn' : 'Hrafnfjord · Routes'
    title.textContent = region ? 'Regional chart' : 'Ravnhavn'
    zoom.hidden = !region
    zoom.textContent = wide ? 'Routes' : '4 × 4 km'
    if (region) {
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
    const inside =
      mapX(at.x) > 10 && mapX(at.x) < 620 && mapY(at.z) > 10 && mapY(at.z) < 560
    if (inside) marker(at.x, at.z, '#234c56', 6)
    status.textContent = [
      active
        ? 'Barley delivery · Take the basket to Asmund at the market.'
        : 'Blue marker · Your position.',
      lastPlotStatus ? 'Barley plot · ' + lastPlotStatus + '.' : '',
      ...(notes?.() ?? []),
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
      if (
        !panel.hidden &&
        standing.has(ownHolding) &&
        (plotStatus?.() ?? '') !== lastPlotStatus
      )
        draw()
    },
  }
}
