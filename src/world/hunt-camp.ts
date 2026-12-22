import type { GameState } from '../save/session.ts'
import type { Quarry, Walker } from './hunt.ts'

export const camp = {
  smoke: { x:-3, z:74 },
  tan: { x:-3, z:81 },
  snare: { x:-4, z:92 },
}
/** How the stations are turned: toward the trail, a little askew. */
export const campYaw = { smoke: 1.85, tan: 2.3, snare: 2.36 }
const snareKey = 'ravnhavn:hunt/snare'
const meats = ['northbound:venison','northbound:boar-meat','northbound:game-meat']
const hide = 'northbound:game-hide'

// The single snare shares the live hare with archery. It never creates
// a second catch. A missed day clears the snare with the rest of the hunt.
export function huntingCamp(game: GameState, hare: Quarry) {
  function armedAt() {
    const saved = game.deltas.get(snareKey)
    return Array.isArray(saved) && saved[0]===game.clock.date.dayNumber && typeof saved[1]==='number'
      ? saved[1] : undefined
  }
  function check() {
    if (hare.state!=='live') return false
    const set = armedAt()
    if (set === undefined || game.clock.state.seconds < set+1800) return false
    Object.assign(hare,camp.snare)
    return true
  }
  function work(p: Walker, use: boolean) {
    const near = (at: {x:number;z:number}) => Math.hypot(p.x-at.x,p.z-at.z)<2.5
    if (near(camp.snare)) {
      if (hare.state!=='live') return 'Hare trail empty until midnight.'
      const set = armedAt()
      if (set!==undefined)
        return 'Snare set · Check in '+Math.max(0,Math.ceil((set+1800-game.clock.state.seconds)/60))+' game min'
      if (!use) return 'N · Set hare snare · 30 game min'
      game.deltas.set(snareKey,[game.clock.date.dayNumber, game.clock.state.seconds])
      return 'Snare set. Return in half an hour, before midnight.'
    }
    const tan = near(camp.tan)
    if (!tan && !near(camp.smoke)) return
    const bag = game.bag.inventory
    const item = tan ? hide : meats.find(id=>bag.count(id))
    const output = tan ? 'northbound:tanned-leather' : 'northbound:smoked-game'
    if (!item || !bag.count(item)) return tan ? 'Tanning frame · Bring a hide' : 'Smoke rack · Bring raw game'
    const name = bag.registry.get(item).name
    if (!use) return 'N · '+(tan?'Tan ':'Smoke ')+name.toLowerCase()
    const next = bag.clone()
    if (!next.take(item,1) || !next.addAll({item:output,count:1})) return 'Make room in your pack first.'
    bag.adopt(next)
    return bag.registry.get(output).name+' ×1 · Sell to '+(tan?'Ketil':'Asmund')+'.'
  }
  return { check, work }
}
