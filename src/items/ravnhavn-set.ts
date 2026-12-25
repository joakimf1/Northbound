import { armoury, twoHands } from './armoury.ts'
import { finishNames } from './palettes.ts'
import type { ItemDefinition } from './definitions.ts'
import { warGear } from './war-gear.ts'

const rigs = ['meshy-humanoid-v1', 'meshy-humanoid-hands-v1']

// Extend the existing definitions in the live registry. Their stable IDs also
// resolve in older saves and in the equipment panel.
export function ravnhavnSet(items: ItemDefinition[]): ItemDefinition[] {
  const fitted = items.map((item) =>
    item.id === 'northbound:spear' || item.id === 'northbound:sword'
      ? { ...item, model: item.id, rigs: [...item.rigs ?? [], ...rigs] }
      : item,
  )
  const patterns = Object.entries(armoury).map(([id, weapon]): ItemDefinition => ({
    id, name:weapon.name, category:'weapon', weight:weapon.weight, stack:1,
    equip:{slot:'mainHand',family:weapon.family,twoHanded:twoHands(id)},
    model:id, rigs,
  }))
  const all: ItemDefinition[] = [...fitted.filter(item=>!(item.id in armoury)), ...patterns, {
    id: 'northbound:broad-axe',
    name: 'Broad axe',
    category: 'weapon',
    weight: 1.2,
    stack: 1,
    equip: { slot: 'mainHand', family: 'axe' },
    model: 'northbound:broad-axe',
    rigs,
  }]
  return all.map(item => supportsFinish(item.id)
    ? { ...item, variants: [...item.variants ?? [], ...finishNames] }
    : item)
}

const shields = warGear.filter((item) => item.category === 'shield').map((item) => item.id)
export function supportsFinish(id: string) {
  return heldProps.has(id) || ['northbound:round-shield', 'northbound:hand-axe', 'northbound:seax', ...shields].includes(id)
}

export const heldProps = new Map([
  ...Object.entries(armoury).map(([id,w]):[string,number]=>[id,w.tip]),
  ['northbound:sword', 0.88],
  ['northbound:spear', 1.38],
  ['northbound:hand-axe', 0.5],
  ['northbound:broad-axe', 0.56],
])
