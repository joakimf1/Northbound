// What Ravnhavn sounds like where you stand: how loud each place is for a
// listener at (x, z) and a given hour. Pure, so it can be tested. The beds
// and one-shot sounds that use these levels are in places-sound.ts; the wind,
// rain, shore, creek and bird calls that were already there stay in
// storm-sound.ts.
import { vik,iron,sites } from './hrafnfjord.ts'
import { fairGround } from './fair-places.ts'
import { hall, insideHall } from './hall-layout.ts'
import { forge } from './ravnhavn-layout.ts'
import { fallsLedge } from './routes.ts'

/** Where the sounds come from (metres, world space). */
export const sources = {
  // The creek leaves the upland a little below the ledge's lip.
  falls: { x: fallsLedge.x, z: fallsLedge.z + 2 },
  hearth: { x: hall.x, z: hall.z },
  market: { x: 3.6, z: 14 },
  forge: { x: forge.x, z: forge.z },
  // The head of the pier, where the skiff lies.
  harbour: { x: -1, z: -2 },
  quay: {x:vik.x,z:0},
  furnace: {x:iron.x-6,z:iron.z+1},
} as const

export interface Mix {
  /** The waterfall's roar. */
  falls: number
  /** Crackle of the hearth fire. */
  fire: number
  /** Talk: the hall in the evening, the market by day. */
  murmur: number
  /** The smith's hammer, in working hours. */
  forge: number
  /** Water against timber and rope: the pier and moorings. */
  harbour: number
  forest: number
  /** Gulls: the harbour, in daylight. */
  gulls: number
  /** Wind over high ground. */
  heights: number
  /** 0 outdoors, 1 well inside the longhouse (outside sounds are muffled). */
  inside: number
}

const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** 1 at the source, falling off with `near` as the half-level distance. */
function reach(distance: number, near: number, far: number, steep = 2) {
  if (distance >= far) return 0
  const raw = 1 / (1 + (distance / near) ** steep)
  const floor = 1 / (1 + (far / near) ** steep)
  return (raw - floor) / (1 - floor)
}

/** Share of a day's hours: 1 between `from` and `to`, easing at both ends. */
function during(hour: number, from: number, to: number, ease = 0.75) {
  return smooth(hour, from - ease, from + ease) * (1 - smooth(hour, to - ease, to + ease))
}

const fires=sites.filter(s=>s.kind==='camp'||s.kind==='kiln')
/** `fair`: the market-day stalls along the trail are open. */
export function soundscape(x: number, y: number, z: number, hour: number, fair = false): Mix {
  const at = (s: { x: number; z: number }) => Math.hypot(x - s.x, z - s.z)
  const inside = insideHall(x, z)
  // Distance to the hall's walls, 0 inside.
  const edge = Math.max(
    Math.abs(x - hall.x) - hall.w / 2,
    Math.abs(z - hall.z) - hall.d / 2,
    0,
  )
  // Through the walls, the room is heard close by: the hearth at the doors
  // and along the walls, the whole hall inside.
  const hearth = inside * (0.4 + 0.6 * reach(at(sources.hearth), 6, 40)) + (1 - inside) * 0.22 * reach(edge, 5, 22)
  // The hall fills for the evening meal and empties at bedtime.
  const crowd = 0.1 + 0.9 * during(hour, 18, 22.5, 0.6)
  const hallTalk = hearth * crowd
  const marketTalk = Math.max(
    0.85 * reach(at(sources.market), 12, 55) * during(hour, 8.5, 16.5),
    fair ? reach(at(fairGround), 17, 70) : 0,
  )
  const work = during(hour, 8, 17)
  const daylight = during(hour, 6, 21, 1.2)
  const harbour = reach(Math.min(at(sources.harbour),at(sources.quay)), 20, 90)
  const inland = smooth(z,48,95)*(1-smooth(y,85,107))
  const forest = inland*smooth(Math.min(at(vik),at(iron)),28,64)
  const fireside=fires.reduce((l,f)=>Math.max(l,.72*reach(at(f),4,21)),0)
  const trading = reach(Math.min(at(vik),at(iron)),9,39)*work
  const muffle = 1 - 0.8 * inside
  return {
    falls: reach(at(sources.falls), 24, 220, 1.7) * muffle,
    fire: Math.max(hearth,fireside),
    forest,
    murmur: Math.max(hallTalk, marketTalk * muffle, trading*.57),
    forge: reach(Math.min(at(sources.forge),at(sources.furnace)), 13, 70) * work * muffle,
    harbour: harbour * muffle,
    gulls: harbour * daylight * muffle,
    heights: smooth(y, 12, 38) * muffle,
    inside,
  }
}

export type PlaceSound = 'warbler' | 'leaves' | 'pop' | 'gull' | 'creak' | 'clink' | 'thud'

export const lengths: Record<PlaceSound, number> = {
  warbler: 1.3,
  leaves: 2.3,
  pop: 0.12,
  gull: 1,
  creak: 1,
  clink: 0.9,
  thud: 0.25,
}

function noise(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s / 2 ** 32) * 2 - 1
  }
}

/** A sound's samples at `rate` Hz, peaking at 1; `variant` 0–2 varies it. */
export function placeWave(kind: PlaceSound, rate: number, variant = 0): Float32Array {
  const data = new Float32Array(Math.ceil(lengths[kind] * rate))
  const random = noise(9100 + variant * 131 + kind.length * 17)
  const v = variant % 3
  if (kind === 'warbler') {
    let phase=0
    for(let i=0;i<data.length;i++){
      const t=i/rate, beat=.21+v*.038, note=Math.floor(t/beat), u=t/beat-note
      const hz=1940+v*270+Math.sin(note*2.8)*390+840*Math.sin(u*3.6)
      phase+=2*Math.PI*hz/rate
      if(note<4 && u<.68)data[i]=Math.sin(Math.PI*u/.68)**2*(Math.sin(phase)+.16*Math.sin(2*phase))
    }
  } else if(kind==='leaves'){
    let low=0,high=0
    for(let i=0;i<data.length;i++){
      const t=i/data.length
      low+=.18*(random()-low)
      high+=.05*(low-high)
      data[i]=(low-high)*Math.sin(Math.PI*t)**2*(.75+.25*Math.sin(t*15+v))
    }
  } else if (kind === 'pop') {
    // A spark: one or two bursts of bright noise that die in a few ms.
    let last = 0
    const hits = v === 1 ? [0, 0.021] : [0]
    for (const start of hits) {
      const length = (0.004 + 0.006 * Math.abs(random())) * rate
      for (let i = 0; i < length; i++) {
        const n = random()
        // First difference: only the highs of the noise remain.
        const sample = (n - last) * Math.exp((-i / length) * 5)
        last = n
        const at = Math.floor(start * rate) + i
        if (at < data.length) data[at]! += sample * (v === 2 ? 0.6 : 1)
      }
    }
  } else if (kind === 'gull') {
    // A gull's cry: a harsh source that climbs and falls, through two bright
    // resonances. The variants are the long "kee-ow", a shorter "kyow" and a
    // pair of quick calls.
    const span = [0.82, 0.5, 0.34][v]!
    const base = [1250, 1480, 1380][v]!
    const calls = v === 2 ? 2 : 1
    let phase = 0
    const formants: [number, number, number][] = [
      [2300, 500, 1],
      [4100, 900, 0.45],
    ]
    const state = formants.map(() => ({ y1: 0, y2: 0 }))
    for (let c = 0; c < calls; c++) {
      const from = c * 0.4
      for (let i = Math.floor(from * rate); i < Math.min(data.length, Math.floor((from + span) * rate)); i++) {
        const t = i / rate - from
        const u = t / span
        // Up fast, then a long slide down, with a wobble.
        const bend = u < 0.22 ? 0.78 + 1.6 * u : 1.13 - 0.55 * (u - 0.22)
        phase += (base * bend * (1 + 0.035 * Math.sin(t * 2 * Math.PI * 31))) / rate
        const p = phase % 1
        let x = (p < 0.3 ? Math.sin((p / 0.3) * Math.PI) : 0) + random() * 0.1
        let y = 0
        formants.forEach(([freq, width, gain], k) => {
          const r = Math.exp((-Math.PI * width) / rate)
          const cc = 2 * r * Math.cos((2 * Math.PI * freq) / rate)
          const s = state[k]!
          const out = x * (1 - r) + cc * s.y1 - r * r * s.y2
          s.y2 = s.y1
          s.y1 = out
          y += out * gain
        })
        x = y
        data[i]! += x * Math.min(1, t / 0.03) * Math.min(1, (span - t) / 0.12) ** 2
      }
    }
  } else if (kind === 'creak') {
    // Timber working against timber: a stick-slip pulse train whose rate
    // wanders, through a wooden resonance, swelling and fading.
    let phase = 0
    let y1 = 0
    let y2 = 0
    const centre = [240, 310, 190][v]!
    const r = Math.exp((-Math.PI * 70) / rate)
    const c = 2 * r * Math.cos((2 * Math.PI * centre) / rate)
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      const speed = 17 + 14 * Math.sin(t * 5.3 + v) + 9 * Math.sin(t * 11.7) + 8 * t
      phase += speed / rate
      const p = phase % 1
      const x = (p < 0.12 ? 1 - p / 0.12 : 0) * (0.7 + 0.3 * random()) + random() * 0.04
      const out = x * (1 - r) + c * y1 - r * r * y2
      y2 = y1
      y1 = out
      data[i] = out * Math.sin((Math.PI * t) / lengths.creak) ** 1.5
    }
  } else if (kind === 'clink') {
    // A hammer on iron: a click, then partials that ring and fade at
    // different rates (a bar, not a bell).
    const base = [1210, 1330, 1130][v]!
    const parts: [number, number, number][] = [
      [1, 1, 0.34],
      [1.52, 0.7, 0.24],
      [2.41, 0.5, 0.16],
      [3.6, 0.3, 0.1],
      [0.42, 0.9, 0.1],
    ]
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      let x = 0
      for (const [ratio, gain, decay] of parts)
        x += gain * Math.sin(2 * Math.PI * base * ratio * t) * Math.exp(-t / decay)
      x += 1.4 * random() * Math.exp(-t * 900)
      data[i] = x * Math.min(1, t * 4000)
    }
  } else {
    // The hammer on hot iron: dull, over at once.
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      low += 0.18 * (random() - low)
      const body = Math.sin(2 * Math.PI * (210 - 90 * Math.min(1, t * 8)) * t) * Math.exp(-t * 28)
      data[i] = (0.8 * body + 0.9 * low * Math.exp(-t * 40)) * Math.min(1, t * 3000)
    }
  }
  let peak = 0
  for (const s of data) peak = Math.max(peak, Math.abs(s))
  if (peak > 0) for (let i = 0; i < data.length; i++) data[i] = data[i]! / peak
  return data
}
