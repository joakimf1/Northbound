import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overlaps, type Box } from '../src/ui/map/lettering.ts'
import { drawMarks, type Live } from '../src/ui/map/marks.ts'
import { hrafnfjord } from '../src/ui/map/hrafnfjord.ts'
import { westreach } from '../src/ui/map/westreach.ts'
import { setPlaces } from '../src/ui/map/places.ts'

// Whatever the window and however close: no name is written over another, over
// a mark, over the buttons or off the sheet.
const sizes = [[352, 488], [584, 255], [716, 540], [930, 690]] as const
const country = hrafnfjord({ trees: [] })

/** A context that measures like a book type and keeps what is written. */
function scribe() {
  const written: { text: string; box: Box }[] = []
  let size = 10
  const own = {
    set font(value: string) { size = parseFloat(/([\d.]+)px/.exec(value)![1]!) },
    measureText: (text: string) => ({ width: text.length * size * 0.47 }),
    fillText: (text: string, x: number, y: number) => written.push({ text, box: { x, y: y - size / 2, w: text.length * size * 0.47, h: size } }),
  }
  const ctx = new Proxy(own, { get: (o, key) => (key in o ? o[key as keyof typeof o] : () => {}), set: (o, key, value) => { if (key === 'font') o.font = value; return true } })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written }
}
const apart = (boxes: readonly Box[], where: string) => {
  for (let i = 0; i < boxes.length; i++)
    for (let j = 0; j < i; j++) assert.ok(!overlaps(boxes[i]!, boxes[j]!), where)
}

test('names of places keep clear of each other at every scale', () => {
  for (const [land, middles] of [[country, [[0, 20], [1200, 30], [620, 520], [600, 1000]]], [westreach(), [[-20, 20], [40, -260], [220, 20], [-150, 40]]]] as const) {
    let most = 0
    for (const [w, h] of sizes)
      for (let scale = 0.2; scale < 15; scale *= 1.22)
        for (const [x, z] of middles) {
          const { ctx } = scribe(), buttons = { x: w - 60, y: h - 140, w: 60, h: 140 }, taken: Box[] = [buttons]
          const put = setPlaces(ctx, land.signs, { x, z, scale }, w, h, 13, taken)
          apart(taken, `${land.name}: ${w}x${h} at ${scale.toFixed(2)}`)
          for (const b of taken.slice(1)) assert.ok(b.x > 0 && b.y > 0 && b.x + b.w < w && b.y + b.h < h)
          most = Math.max(most, put.filter((p) => p.name).length)
        }
    assert.ok(most > 7, `${land.name}: ${most}`)
  }
})

test('a phone shows fewer names than a desk, and the weightiest of them', () => {
  const named = (w: number, h: number, scale: number) =>
    setPlaces(scribe().ctx, country.signs, { x: 5, z: 25, scale }, w, h, 5, []).filter((p) => p.name).map((p) => p.sign.name)
  const phone = named(352, 488, 4.3), desk = named(930, 690, 8.5)
  assert.ok(phone.length < desk.length)
  for (const name of ['Pier', 'Smithy', 'Longhouse']) assert.ok(phone.includes(name) && desk.includes(name), name)
  assert.ok(!phone.includes('Gathering place') && desk.includes('Gathering place'))
})

test('people, markers and the next step never lie under a name', () => {
  const people = [['Ulf', 0.7, 8], ['Asmund', 4.4, 12.5], ['Torstein', -13, 21], ['Eirik', 5.6, 6.4], ['Hallvard', 24, 18], ['Ketil', -1, 92]]
    .map(([name, x, z]) => ({ id: String(name), name: String(name), x: Number(x), z: Number(z), met: true }))
  const live: Live = {
    you: { x: 3, z: 27, yaw: 1 }, people, crowd: true, following: 'Asmund', goal: { x: 24, z: 18, label: 'Hallvard' },
    markers: [{ x: 6, z: 22 }, { x: 300, z: 300 }], traffic: [], errands: [{ x: 3.6, z: 14 }], own: [],
  }
  for (const [w, h] of sizes)
    for (let scale = 0.3; scale < 15; scale *= 1.3) {
      const { ctx, written } = scribe()
      drawMarks(ctx, { x: 5, z: 25, scale }, w, h, undefined, country, [], new Map(), live)
      const names = written.filter((t) => !/^\d$/.test(t.text)).map((t) => t.box), me = { x: w / 2 - 2 * scale - 9, y: h / 2 + 2 * scale - 9, w: 18, h: 18 }
      apart([...names, me], `${w}x${h} at ${scale.toFixed(2)}`)
    }
})
