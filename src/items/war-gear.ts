// PROPOSED helmets, shields and guards of arms and shins beside the starter
// set (catalog.ts). They differ in looks, weight and price only: what armour
// does in a fight waits for the owner's balance. Every model is a node of
// public/assets/items/war-gear.glb, built by tools/war-gear.
import type { EquipSpec, ItemDefinition } from './definitions.ts'

const rigs = ['meshy-humanoid-v1', 'meshy-humanoid-hands-v1']

function worn(name: string, title: string, weight: number, equip: EquipSpec, category: ItemDefinition['category'] = 'armor'): ItemDefinition {
  const id = 'northbound:' + name
  return { id, name: title, category, weight, stack: 1, equip, model: id, rigs }
}
const head: EquipSpec = { slot: 'head' }, arm: EquipSpec = { slot: 'offHand', family: 'shield' }

export const warGear: readonly ItemDefinition[] = [
  // Helmets and hats
  worn('fur-hat', 'Fur-trimmed hat', 0.3, head, 'clothing'),
  worn('leather-cap', 'Leather cap', 0.4, head),
  worn('mail-coif', 'Mail coif', 1.9, head),
  worn('nasal-helmet', 'Nasal helmet', 1.5, head),
  worn('spectacle-helmet', 'Spectacle helmet', 2.1, head),
  worn('crested-helmet', 'Crested helmet', 2.6, head),
  // Shields
  worn('hide-targe', 'Hide targe', 2.2, arm, 'shield'),
  worn('ship-shield', 'Ship shield', 3.6, arm, 'shield'),
  worn('battered-shield', 'Battered shield', 3.9, arm, 'shield'),
  worn('gilded-shield', 'Gilded shield', 5, arm, 'shield'),
  worn('iron-bound-shield', 'Iron-bound shield', 6.2, arm, 'shield'),
  // Guards, over the sleeves and over the leg wraps, which belong to the shoes
  worn('leather-bracers', 'Leather bracers', 0.4, { slot: 'hands', layer: 1 }),
  worn('splinted-bracers', 'Splinted bracers', 0.9, { slot: 'hands', layer: 1 }),
  worn('splinted-greaves', 'Splinted greaves', 1.8, { slot: 'feet', layer: 1 }),
]
