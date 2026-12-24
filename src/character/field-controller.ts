import type { Motor } from './motor.ts'
import { FieldActions, streamAt } from './field-actions.ts'
import { eatFood, serving } from '../npc/market-job.ts'
import type { GameState } from '../save/session.ts'
import type { hunt, Walker } from '../world/hunt.ts'

export function fieldController(
  game: GameState,
  walker: () => Motor,
  hunting: ReturnType<typeof hunt>,
  available: () => boolean,
  clear: () => void,
  refresh: () => void,
  say: (message: string) => void,
  height: (x: number, z: number) => number,
) {
  const field = new FieldActions()
  function ready() {
    const at = walker().current
    return (
      available() &&
      !walker().flying &&
      at.grounded &&
      !at.travel?.climb &&
      !field.busy
    )
  }
  function eat(slot: number) {
    const food = serving(game.bag.inventory.at(slot)?.item ?? '')
    if (!food || !ready() || !eatFood(game, slot)) return false
    clear()
    field.start(food)
    say('Well fed · Move 8% faster.')
    return true
  }
  function gesture(e: KeyboardEvent) {
    if (
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      (e.code !== 'Digit6' && e.code !== 'Digit7') ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    )
      return
    const sit = e.code === 'Digit6'
    if (sit && field.active?.kind === 'sit') return field.rise()
    if (!ready()) return
    const at = walker().current
    if (sit && (at.travel?.water ?? 0) > 0.05)
      return say('Find dry ground to sit.')
    clear()
    if (sit) field.start('sit', { seat: walker().rest() })
    else {
      const target = !e.shiftKey ? streamAt(at) : undefined
      field.start(target ? 'water' : e.shiftKey ? 'skin' : 'horn', { target })
    }
  }
  function beginHunt(at: Walker) {
    if (!ready()) return
    const q = hunting.nearby(at)
    if (q) {
      const day = game.clock.date.dayNumber
      clear()
      field.start('dress', {
        target: {
          x: q.x,
          z: q.z,
          y: q.y + Math.min(0.33, q.site.chest * 0.38),
        },
        finish() {
          if (game.clock.date.dayNumber !== day)
            return say('The carcass is gone.')
          const result = hunting.dress(walker().current, q.site.id)
          refresh()
          if (result) say(result)
        },
      })
      return 'Dressing ' + q.site.name.toLowerCase() + ' · Move to cancel'
    }
    if (hunting.work(at)) return hunting.dress(at)
    const mark = hunting.trace(at)
    if (!mark) return
    clear()
    field.start('inspect', {
      target: { x: mark.x, z: mark.z, y: height(mark.x, mark.z) },
      finish: () => say(mark.report),
    })
    return 'Examining the trail…'
  }
  return { field, eat, gesture, beginHunt }
}
