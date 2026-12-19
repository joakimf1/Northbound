import type { Vec } from '../combat/archery.ts'
import type { GameState } from '../save/session.ts'
import { practice } from '../simulation/skills.ts'

// Two clearings east of the inland trail, surveyed against the cove grid.
// Ranges, alert distances and yields are proposed balance.
const clearings = [
  { id: 'ravnhavn:game/stag', kind: 'stag', name: 'Red deer', x: -7.35, z: 104,
    low: -16, high: -2, chest: .96, meat: 'northbound:venison', portions: 3 },
  { id: 'ravnhavn:game/boar', kind: 'boar', name: 'Wild boar', x: -11, z: 132,
    low: -18, high: -2, chest: .57, meat: 'northbound:boar-meat', portions: 2 },
] as const

type Walker = { x: number; z: number; speed: number }
type Ground = (x: number, z: number) => number

function animal(site: typeof clearings[number], ground: Ground) {
  return {
    site, x: Number(site.x), z: Number(site.z), y: ground(site.x, site.z),
    speed: 0, direction: -1, phase: 0, time: 0, alert: false,
    state: 'live' as 'live' | 'down' | 'taken', fall: 0,
  }
}
export type Quarry = ReturnType<typeof animal>

// First intersection of an arrow segment and an ellipsoid in metres.
function entry(a: Vec, b: Vec, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const u = (a.x-x)/rx, v = (a.y-y)/ry, w = (a.z-z)/rz
  const dx = (b.x-a.x)/rx, dy = (b.y-a.y)/ry, dz = (b.z-a.z)/rz
  const c = u*u + v*v + w*w - 1
  if (c <= 0) return 0
  const d = dx*dx + dy*dy + dz*dz
  const dot = u*dx + v*dy + w*dz
  const disc = dot*dot - d*c
  if (disc < 0 || dot >= 0 || !d) return Infinity
  const t = (-dot-Math.sqrt(disc))/d
  return t <= 1 ? t : Infinity
}

export function hunt(game: GameState, ground: Ground) {
  const herd = clearings.map(site => animal(site, ground))
  let loaded: GameState['deltas'] | undefined
  let day = -1
  function sync() {
    const today = game.clock.date.dayNumber
    if (loaded === game.deltas && today === day) return
    loaded = game.deltas
    day = today
    for (const q of herd) {
      Object.assign(q, animal(q.site, ground))
      const data = loaded.get(q.site.id)
      if (!data || typeof data !== 'object' || Array.isArray(data) || data.day !== day) continue
      if (typeof data.x !== 'number' || data.x < q.site.low || data.x > q.site.high) continue
      q.x = data.x
      q.direction = data.direction === 1 ? 1 : -1
      q.y = ground(q.x, q.z)
      q.state = data.taken ? 'taken' : 'down'
      q.fall = 1
    }
  }
  function save(q: Quarry) {
    game.deltas.set(q.site.id, { day, x: q.x, direction: q.direction, taken: q.state === 'taken' })
  }
  function step(dt: number, player: Walker) {
    sync()
    for (const q of herd) {
      if (q.state !== 'live') {
        q.fall = Math.min(1, q.fall + dt * 2.6)
        continue
      }
      const distance = Math.hypot(q.x - player.x, q.z - player.z)
      if (distance > 65) continue
      q.time += dt
      q.alert = distance < 15
      const flee = distance < (player.speed > 2 ? 13 : 5)
      const { low, high } = q.site
      if (flee) q.direction = player.x < q.x ? 1 : -1
      const atEdge = q.direction > 0 ? q.x >= high : q.x <= low
      if (atEdge && !flee) q.direction *= -1
      const walking = !q.alert && q.time % 11 > 7
      q.speed = flee ? (atEdge ? 0 : 4.8) : walking ? .62 : 0
      if (!q.speed) continue
      q.x = Math.max(low, Math.min(high, q.x + q.direction * q.speed * dt))
      q.y = ground(q.x, q.z)
      q.phase += q.speed * dt * (flee ? 3.6 : 5.4)
    }
  }
  function cast(a: Vec, b: Vec) {
    let closest: { fraction: number; animal: string } | undefined
    for (const q of herd) {
      if (q.state !== 'live') continue
      const stag = q.site.kind === 'stag'
      const y = q.y + q.site.chest
      const fraction = Math.min(
        entry(a,b,q.x,y,q.z,.66,.34,.265),
        entry(a,b,q.x+.69*q.direction,y+(stag ? .31 : 0),q.z,.26,stag ? .39 : .22,.19),
      )
      if (fraction < (closest?.fraction ?? Infinity)) closest = { fraction, animal: q.site.id }
    }
    return closest
  }
  function hit(id: string, weapon: 'arrow' | 'spear' = 'arrow') {
    sync()
    const q = herd.find(a => a.site.id === id)
    if (!q || q.state !== 'live') return
    q.state = 'down'
    q.speed = 0
    save(q)
    if (weapon==='arrow') practice(game, 'archery', 2)
    return q.site.name + ' down. Approach and press N to dress it before midnight.'
  }
  function nearby(p: Walker) {
    return herd.find(q => q.state === 'down' && Math.hypot(q.x-p.x,q.z-p.z) < 2.6)
  }
  function dress(p: Walker) {
    sync()
    const q = nearby(p)
    if (!q) return
    const pack = game.bag.inventory.clone()
    if (!pack.addAll({ item: q.site.meat, count: q.site.portions }) ||
        !pack.addAll({ item: 'northbound:game-hide', count: 1 }))
      return 'Make room for both meat and hide, then try again.'
    game.bag.inventory.adopt(pack)
    q.state = 'taken'
    save(q)
    return pack.registry.get(q.site.meat).name + ' ×' + q.site.portions + ' and a hide. Asmund buys meat, Ketil buys hides.'
  }
  function hint(p: Walker) {
    const down = nearby(p)
    if (down) return 'N · Dress ' + down.site.name.toLowerCase()
    for (const q of herd) {
      if (q.state === 'taken' || Math.abs(p.z-q.z)>6 || p.x < q.site.low-3 || p.x > 3) continue
      if (q.state === 'down') return q.site.name + ' down · Approach to collect'
      return q.site.name + ' tracks · ' + (p.x > q.x ? 'East' : 'West') + ' · C to walk quietly'
    }
    return ''
  }
  sync()
  return { herd, step, cast, hit, dress, hint }
}
