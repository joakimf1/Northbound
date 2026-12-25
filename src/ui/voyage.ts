// The days at sea: the chart of the known world with the Fulmar crossing it,
// and a line of what the days were like. It covers the view while one land is
// put away and the other made ready, and closes once she has arrived and the
// land is there. Enter, Space, F or a tap hurries her along.
import './voyage.css'
import { extent, westward } from './map/lands.ts'
import { knarr } from './map/ornaments.ts'
import { worldSource } from './map/known-world.ts'
import type { Point } from './map/country.ts'
import type { Sheet } from './map/sheet.ts'
import { loadLettering } from './map/type/load.ts'

export interface Voyage {
  /** Outward from Ravnhavn, or home. */
  out: boolean
  days: number
  /** One line for each day. */
  log: readonly string[]
  /** What the plate says once she is in. */
  landfall: string
  /** Already there: only the chart, until the land is ready (a save being loaded). */
  still?: boolean
  /** Does a little of the making ready, for at most `ms`; how far it is, 0–1. */
  work(ms: number): number
  /** The land is ready behind the chart. */
  done(): void
}

/** Seconds for a day at sea, when nobody is in a hurry. */
const pace = 2.4
/** Milliseconds of every frame given to making the land. */
const share = 11
const smooth = (t: number) => t * t * (3 - 2 * t)

/** The way over the sea, at even speed. */
function along(way: readonly Point[]) {
  const lengths = [0]
  for (let i = 1; i < way.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(way[i]![0] - way[i - 1]![0], way[i]![1] - way[i - 1]![1]))
  const long = lengths.at(-1)!
  return (t: number): Point => {
    const want = Math.max(0, Math.min(1, t)) * long
    let i = 1
    while (i < way.length - 1 && lengths[i]! < want) i++
    const [ax, az] = way[i - 1]!, [bx, bz] = way[i]!, s = (want - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]!)
    return [ax + (bx - ax) * s, az + (bz - az) * s]
  }
}

export function voyageScreen(clearInput: () => void) {
  const panel = document.createElement('section')
  panel.id = 'voyage'
  panel.hidden = true
  panel.tabIndex = -1
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-modal', 'true')
  panel.setAttribute('aria-label', 'At sea')
  const chart = document.createElement('canvas'), plate = document.createElement('div'), day = document.createElement('h2'), text = document.createElement('p')
  plate.className = 'voyage-log'
  plate.setAttribute('aria-live', 'polite')
  plate.append(day, text)
  panel.append(chart, plate)
  document.body.append(panel)

  let trip: Voyage | undefined, sheet: Sheet | undefined, painting: Generator<void, Sheet> | undefined
  let sailed = 0, ready = 0, hurry = false, leaving = 0, w = 0, h = 0
  let way = along(westward)

  /** The stretch of sea she crosses, whatever the shape of the window. */
  function view() {
    const xs = westward.map((p) => p[0]), zs = westward.map((p) => p[1])
    const wide = Math.max(...xs) - Math.min(...xs) + 170, high = 340
    const scale = Math.max(Math.min(w / wide, h / high), h / (extent.z1 - extent.z0), w / (extent.x1 - extent.x0))
    const half = h / 2 / scale
    return {
      scale,
      x: Math.max(extent.x0 + w / 2 / scale, (Math.max(...xs) + Math.min(...xs)) / 2 - 14),
      z: Math.max(extent.z0 + half, Math.min(extent.z1 - half, (Math.max(...zs) + Math.min(...zs)) / 2)),
    }
  }
  function lay() {
    w = innerWidth
    h = innerHeight
    const dpr = Math.min(devicePixelRatio, 2)
    chart.width = Math.round(w * dpr)
    chart.height = Math.round(h * dpr)
    // Something to look at at once; the finished sheet follows.
    const quick = worldSource.paint(view(), w, h, dpr, undefined, 'quick')
    for (let step = quick.next(); ; step = quick.next()) if (step.done) { sheet = step.value; break }
    painting = worldSource.paint(view(), w, h, dpr)
  }
  function draw() {
    const ctx = chart.getContext('2d')!
    if (!sheet) return
    const { scale, dpr } = sheet, X = (x: number) => (x - sheet!.x0) * scale, Y = (z: number) => (z - sheet!.z0) * scale
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.drawImage(sheet.canvas, 0, 0, w, h)
    if (!trip) return
    const t = smooth(sailed), at = way(t), size = Math.max(9, Math.min(17, 5.4 * scale))
    // Her wake, in red ink.
    ctx.beginPath()
    for (let i = 0; !trip.still && i <= 60; i++) { const [x, z] = way((t * i) / 60); if (i) ctx.lineTo(X(x), Y(z)); else ctx.moveTo(X(x), Y(z)) }
    ctx.setLineDash([size * 0.34, size * 0.3])
    ctx.lineCap = 'round'
    ctx.lineWidth = Math.max(1.6, size * 0.17)
    ctx.strokeStyle = '#8f2f22'
    ctx.stroke()
    ctx.setLineDash([])
    const bob = trip.still ? 0 : Math.sin(sailed * 60) * size * 0.05
    knarr(ctx, X(at[0]), Y(at[1]) + bob, size, trip.out)
  }
  function tell() {
    if (!trip) return
    const last = sailed >= 1, n = Math.min(trip.days, 1 + Math.floor(sailed * trip.days))
    const head = last || trip.still ? trip.landfall : `Day ${n} at sea`, line = last || trip.still ? (ready >= 1 ? '' : 'The land comes up out of the haze …') : trip.log[(n - 1) % trip.log.length]!
    if (day.textContent !== head) day.textContent = head
    if (text.textContent !== line) text.textContent = line
  }
  const press = () => { if (trip) hurry = true }
  panel.addEventListener('pointerdown', press)
  window.addEventListener('keydown', (e) => {
    if (!trip) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (['Enter', 'Space', 'KeyF', 'KeyN', 'Escape'].includes(e.code) && !e.repeat) press()
  }, { capture: true })
  window.addEventListener('resize', () => { if (trip) lay() })

  return {
    get active() {
      return !!trip
    },
    /** Nothing of the world can be seen behind it. */
    get covers() {
      return !!trip && !leaving
    },
    begin(voyage: Voyage) {
      trip = voyage
      sailed = voyage.still ? 1 : 0
      ready = leaving = 0
      hurry = false
      way = along(voyage.out ? westward : [...westward].reverse())
      loadLettering(() => { if (trip) painting = worldSource.paint(view(), w, h, Math.min(devicePixelRatio, 2)) })
      panel.hidden = false
      panel.classList.remove('leaving')
      lay()
      tell()
      draw()
      clearInput()
      panel.focus({ preventScroll: true })
    },
    /** Every frame while it is up; `dt` in seconds. */
    update(dt: number) {
      if (!trip) return
      if (leaving) {
        leaving -= dt
        if (leaving > 0) return
        leaving = 0
        trip = undefined
        panel.hidden = true
        sheet = painting = undefined
        // The memory of the sheet goes back at once.
        chart.width = chart.height = 0
        return
      }
      const step = Math.min(dt, 0.1)
      if (painting) {
        const until = performance.now() + 6
        while (painting && performance.now() < until) { const { done, value } = painting.next(); if (done) { sheet = value as Sheet; painting = undefined } }
      }
      if (ready < 1) ready = trip.work(share)
      // She does not come in before the land is there to come in to.
      const limit = ready >= 1 ? 1 : 0.35 + 0.6 * ready
      if (sailed < 1) sailed = Math.min(1, Math.max(sailed, Math.min(limit, sailed + (step * (hurry ? 4 : 1)) / (pace * trip.days))))
      tell()
      draw()
      if (sailed >= 1 && ready >= 1) {
        trip.done()
        clearInput()
        leaving = 0.7
        panel.classList.add('leaving')
      }
    },
    /** Puts it away at once: another game is begun. */
    stop() {
      trip = undefined
      sheet = painting = undefined
      leaving = 0
      panel.hidden = true
    },
  }
}
