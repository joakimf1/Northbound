// Keeps the sheets of a map: paints the one under the view a little at a time
// between frames, wider than the window so it can be dragged about, and lays
// the finished sheets over each other. The panel only says what it looks at.
import type { Area } from './field.ts'
import { small } from './places.ts'
import type { Finish, Sheet, View } from './sheet.ts'

/** Something that can be drawn at any scale: a country, or the chart of them all. */
export interface Source {
  id: string
  bounds: Area
  paint(view: View, w: number, h: number, dpr: number, last?: Sheet, finish?: Finish): Generator<void, Sheet>
}

/** How far beyond the window a sheet reaches on every side, as a share of it. */
const margin = 0.2
/** Milliseconds a view must rest before a sheet of another scale is begun. */
const rest = 130
const fade = 190

const now = () => performance.now()
/** Lets go of the memory at once; some browsers hold on to it otherwise. */
const release = (sheet: Sheet) => {
  sheet.canvas.width = 0
  sheet.canvas.height = 0
}

export class Painter {
  private source: Source
  private view: View = { x: 0, z: 0, scale: 1 }
  private w = 1
  private h = 1
  private dpr = 1
  private changed = 0
  private sheets: { sheet: Sheet; since: number }[] = []
  private wide: Sheet | undefined
  private work: { view: View; wide: boolean; run: Generator<void, Sheet> } | undefined

  constructor(source: Source) {
    this.source = source
  }

  /** The newest finished sheet: names, marks and heights are read from it. */
  get sheet(): Sheet | undefined {
    return this.sheets.at(-1)?.sheet
  }
  /** Nothing left to paint or to fade in. */
  get settled() {
    return !this.work && !this.due() && now() - (this.sheets.at(-1)?.since ?? 0) > fade
  }

  /** Turns to a view. Without any sheet yet, a coarse one is painted on the spot. */
  look(view: View, w: number, h: number, dpr: number) {
    if (view.scale !== this.view.scale || w !== this.w || h !== this.h) this.changed = now()
    this.view = view
    this.w = w
    this.h = h
    this.dpr = dpr
    if (this.sheets.length) return
    const run = this.begin(view, 'quick')
    for (;;) {
      const step = run.next()
      if (step.done) return this.add(step.value)
    }
  }

  private begin(view: View, finish: Finish = 'full') {
    const w = Math.round(this.w * (1 + 2 * margin)), h = Math.round(this.h * (1 + 2 * margin))
    // On whole pixels of the last sheet of this scale, so nothing shivers.
    const last = this.sheet?.scale === view.scale ? this.sheet : undefined, step = 1 / (view.scale * this.dpr)
    const x = last ? last.x0 + Math.round((view.x - last.x0) / step) * step : view.x
    const z = last ? last.z0 + Math.round((view.z - last.z0) / step) * step : view.z
    return this.source.paint({ x, z, scale: view.scale, tiny: small(this.w, this.h) }, w, h, this.dpr, last, finish)
  }
  private add(sheet: Sheet) {
    this.sheets.push({ sheet, since: this.sheets.length ? now() : -Infinity })
    while (this.sheets.length > 2) release(this.sheets.shift()!.sheet)
  }

  /** Whether the view asks for another sheet than the newest. */
  private due() {
    const s = this.sheet, { x, z, scale } = this.view
    if (!s || s.coarse) return true
    if (s.scale !== scale || s.dpr !== this.dpr) return now() - this.changed > rest
    const { bounds } = this.source, spare = 0.06
    const hw = (this.w * (0.5 + spare)) / scale, hh = (this.h * (0.5 + spare)) / scale
    return Math.max(x - hw, bounds.x0) < s.x0 - 1e-6 || Math.max(z - hh, bounds.z0) < s.z0 - 1e-6 ||
      Math.min(x + hw, bounds.x1) > s.x1 + 1e-6 || Math.min(z + hh, bounds.z1) > s.z1 + 1e-6
  }

  /** Paints on for about `budget` milliseconds. True while the picture changes. */
  step(budget: number) {
    const until = now() + budget
    if (this.work && !this.work.wide && this.work.view.scale !== this.view.scale) this.work = undefined
    if (!this.work) {
      if (this.due()) this.work = { view: this.view, wide: false, run: this.begin(this.view) }
      else if (!this.wide) {
        // The whole land at a low scale, to have something under a fast drag.
        const { x0, z0, x1, z1 } = this.source.bounds, scale = Math.min(1000 / (x1 - x0), 1000 / (z1 - z0))
        const view = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, scale }
        this.work = { view, wide: true, run: this.source.paint(view, (x1 - x0) * scale, (z1 - z0) * scale, 1, undefined, 'ground') }
      }
    }
    while (this.work && now() < until) {
      const step = this.work.run.next()
      if (!step.done) continue
      if (this.work.wide) this.wide = step.value
      else this.add(step.value)
      this.work = undefined
      return true
    }
    return now() - (this.sheets.at(-1)?.since ?? 0) < fade + 40
  }

  draw(ctx: CanvasRenderingContext2D) {
    const { x, z, scale } = this.view, { w, h, dpr } = this
    const lay = (s: Sheet) => {
      const size = scale / s.scale, left = w / 2 + (s.x0 - x) * scale, top = h / 2 + (s.z0 - z) * scale
      const whole = (v: number) => (size === 1 ? Math.round(v * dpr) / dpr : v)
      ctx.drawImage(s.canvas, whole(left), whole(top), s.w * size, s.h * size)
    }
    if (this.wide) lay(this.wide)
    this.sheets.forEach(({ sheet, since }) => {
      ctx.globalAlpha = Math.min(1, (now() - since) / fade)
      lay(sheet)
    })
    ctx.globalAlpha = 1
  }

  /** Paints everything anew, as when the lettering has loaded. */
  refresh() {
    this.work = undefined
    this.wide = undefined
    if (this.sheet) this.sheet.coarse = true
  }

  /** Keeps the newest sheet only, or none. */
  rest(all = false) {
    this.work = undefined
    while (this.sheets.length > (all ? 0 : 1)) release(this.sheets.shift()!.sheet)
    if (all && this.wide) {
      release(this.wide)
      this.wide = undefined
    }
  }
}
