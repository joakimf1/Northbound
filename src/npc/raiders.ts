// Who waits at the camps on the fjord roads: which person in which outfit
// (src/character/figures.ts, outfits.ts), and how each of them fights
// (src/combat/manners.ts). Plain data, one band a day in turn.
import type { Person } from '../character/brigands.ts'
import { manners, type Manner } from '../combat/manners.ts'

/** One raider: who, and how he fights. */
export interface Raider {
  person: Person
  manner: Manner
}
const raider = (person: Person, manner: Manner): Raider => ({ person, manner })
/**
 * Who waits at each road's camp (src/economy/caravans.ts `lines`), leader
 * first: one band a day, in turn. No two people on the roads look alike.
 */
export const roadBands: Readonly<Record<'salt' | 'fish' | 'iron', readonly (readonly Raider[])[]>> = {
  salt: [
    [raider('raider-masked/own', 'axe')],
    [raider('raider-hooded/ferryman', 'spear')],
    [raider('outlaw/reaver', 'shield')],
    [raider('raider-masked/scout', 'knife')],
  ],
  fish: [
    [raider('raider-chief/own', 'axe'), raider('raider-masked/poacher', 'knife')],
    [raider('outlaw/housecarl', 'shield'), raider('raider-hooded/exile', 'axe')],
    [raider('raider-chief/own', 'axe'), raider('raider-hooded/pilgrim', 'spear')],
    [raider('outlaw/housecarl', 'shield'), raider('raider-masked/poacher', 'knife')],
  ],
  iron: [
    [raider('raider-chief/skipper', 'spear')],
    [raider('outlaw/wrecker', 'shield')],
    [raider('raider-masked/courier', 'knife')],
    [raider('raider-hooded/forester', 'axe')],
  ],
}
/** The band at a road's camp on a day of the calendar. */
export const bandOn = (line: keyof typeof roadBands, dayNumber: number) => {
  const bands = roadBands[line]
  return bands[((dayNumber % bands.length) + bands.length) % bands.length]!
}

/** Every mix of raiders there is, by name and the lone ones first, for the developer panel. */
export const meetings: readonly { name: string; band: readonly Raider[] }[] = (() => {
  const found = new Map<string, readonly Raider[]>()
  for (const band of Object.values(roadBands).flat().sort((a, b) => a.length - b.length)) {
    const name = band.map((r) => manners[r.manner].name).join(' and ')
    if (!found.has(name)) found.set(name, band)
  }
  return [...found].map(([name, band]) => ({ name, band }))
})()
