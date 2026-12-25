import type { GameState } from '../save/session.ts'
import type { Point } from './layout.ts'

const marks = ['Sun', 'Thorn', 'Ice'] as const
const prefix = 'ravnhavn:hollows/trial/'
export const trials = [
  {
    id: 'fox',
    name: 'Fox Howe',
    x: 80,
    z: 58.5,
    side: -1,
    order: [1, 2, 0],
    line: 'A thorn draws blood. The stream freezes. At last the sun returns.',
    item: 'northbound:fox-ring',
    reward: 'Foxfire, an amber ring. Wear it to call Huldra at any dawn.',
  },
  {
    id: 'whale',
    name: 'Whale Howe',
    x: 98,
    z: 31.5,
    side: 1,
    order: [2, 0, 1],
    line: 'The sea lies frozen. Light breaks the floes. A thorn catches the sail.',
    item: 'northbound:whale-ring',
    reward: 'Whalebone, a ring of blue silver. Wear it to call the draug at any midnight.',
  },
] as const
export type Trial = (typeof trials)[number]
export const pillars = trials.flatMap((t) =>
  marks.map((mark, i) => ({ trial: t, mark, i, x: t.x + 3 * i, z: t.z })),
)
export const coffers = trials.map((t) => ({ trial: t, x: t.x + 9, z: t.z }))
export function progress(game: GameState, t: Trial) {
  const n = game.deltas.get(prefix + t.id)
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 4 ? n : 0
}
export function worn(game: GameState, item: string) {
  return (
    game.bag.equipment.at('accessory/0')?.item === item || game.bag.equipment.at('accessory/1')?.item === item
  )
}
export function trialAction(game: GameState, p: Point, use: boolean) {
  for (const { trial: t, x, z } of coffers) {
    if (Math.hypot(p.x - x, p.z - z) > 1.55) continue
    const n = progress(game, t)
    if (n === 4) return
    if (!use) return '[N] ' + (n === 3 ? 'Open ' : 'Read the lock of ') + t.name
    if (n < 3) {
      game.deltas.set(prefix + t.id, n)
      return t.line + ' · ' + n + '/3'
    }
    if (!game.bag.inventory.addAll({ item: t.item, count: 1 }))
      return 'Make room for the ring. The lock stays open.'
    game.deltas.set(prefix + t.id, 4)
    return t.reward
  }
  for (const pillar of pillars) {
    if (Math.hypot(p.x - pillar.x, p.z - pillar.z) > 1.45) continue
    const { trial: t, mark, i } = pillar,
      n = progress(game, t)
    if (n >= 3) return
    if (!use) return '[N] Press ' + mark + ' · ' + n + '/3'
    const next = t.order[n] === i ? n + 1 : 0
    game.deltas.set(prefix + t.id, next)
    if (next === 3) return t.name + ' · Three stones burn. The bronze lock opens.'
    return (next ? mark + ' · ' + next + '/3' : 'The stones go dark.') + ' ' + t.line
  }
}
export function trialNotes(game: GameState) {
  const lines: string[] = []
  for (const t of trials) {
    const n = progress(game, t)
    if (n === 4) lines.push(t.reward)
    else if (n === 3) lines.push(t.name + ' · Open the coffer east of the three stones.')
    else if (game.deltas.has(prefix + t.id) || game.deltas.has('ravnhavn:hollows/' + t.id))
      lines.push(
        t.name + (t.id === 'fox' ? ' · Southwest' : ' · Northeast') + ' gallery · ' + n + '/3 · ' + t.line,
      )
  }
  return lines
}
