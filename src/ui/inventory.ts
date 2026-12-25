// The inventory: the traveller as he stands, large in the middle of the night
// sky, with what he wears in frames on both sides, his arrows and food on the
// left and the bag on the right. I opens and closes it. A frame or the bag
// opens a drawer with what fits; click an item to read about it, then Equip,
// Unequip or Eat (double-click does the same). The arrow keys go from frame to
// frame, B opens the bag, Escape goes one step back. While it is open the
// keyboard belongs to it and the player stands still. DOM is built with
// textContent only.
import { garment, wardrobe, type Part } from '../character/clothes.ts'
import { dyes } from '../character/dyes.ts'
import { forms, weapons } from '../character/forms.ts'
import { styleFor } from '../character/weapon-motion.ts'
import { SLOT_KINDS, type ItemDefinition, type SlotKind } from '../items/definitions.ts'
import type { Position } from '../items/equipment.ts'
import { finishFor } from '../items/finishes.ts'
import type { ItemStack } from '../items/inventory.ts'
import type { Bag } from '../items/kit.ts'
import { finishNames, palettes } from '../items/palettes.ts'
import { clothesPicture, picture } from '../items/pictures.ts'
import { serving } from '../npc/market-job.ts'
import type { Wardrobe } from './appearance.ts'
import type { PackView } from './pack-view.ts'

const reasons = {
  'not-equippable': 'That cannot be worn.',
  'inventory-full': 'No room in the bag for what it would replace.',
  'empty-slot': 'Nothing there.',
} as const

const slotLabel: Record<SlotKind, string> = {
  head: 'Head',
  shoulders: 'Shoulders',
  torso: 'Body',
  hands: 'Hands',
  legs: 'Legs',
  feet: 'Feet',
  cloak: 'Cloak',
  belt: 'Belt',
  mainHand: 'Main hand',
  offHand: 'Off hand',
  ranged: 'Ranged',
  quiver: 'Quiver',
  accessory: 'Ring',
}

/** Rows to list: each kind's first position, plus anything else worn. */
export function equipmentRows(worn: readonly Position[]): Position[] {
  const rows = new Set<Position>(SLOT_KINDS.map((k) => `${k}/0` as Position))
  rows.add('accessory/1')
  for (const p of worn) rows.add(p)
  const key = (p: Position) => {
    const [slot, layer] = p.split('/')
    return SLOT_KINDS.indexOf(slot as SlotKind) * 10 + Number(layer)
  }
  return [...rows].sort((a, b) => key(a) - key(b))
}

export function positionLabel(position: Position) {
  const [slot, layer] = position.split('/') as [SlotKind, string]
  const base = slotLabel[slot]
  return slot === 'torso' || slot === 'accessory'
    ? `${base} ${Number(layer) + 1}`
    : base
}

/** The frames on either side of him, from the top. */
const sides: readonly (readonly SlotKind[])[] = [
  ['head', 'torso', 'ranged', 'mainHand'],
  ['cloak', 'hands', 'legs', 'offHand'],
]
/** What stands as a shadow in an empty frame. */
const shadows: Record<SlotKind, string> = {
  head: 'iron-helmet', shoulders: 'wool-cloak', torso: 'wool-tunic', hands: 'leather-gloves', legs: 'wool-trousers', feet: 'leather-shoes',
  cloak: 'wool-cloak', belt: 'leather-belt', mainHand: 'hand-axe', offHand: 'round-shield', ranged: 'hunting-bow', quiver: 'arrow', accessory: 'silver-ring',
}
/** Where nothing from the bag is worn over them, the clothes he has chosen show. */
const own: Partial<Record<SlotKind, Part>> = { torso: 'tunic', legs: 'trousers', cloak: 'cloak' }
const dyeOf = { tunic: 'cloth', trousers: 'trouserDye', cloak: 'cloakDye' } as const
/** Counted under the bag. */
const stores = ['northbound:silver-penny', 'northbound:iron-bar', 'northbound:pine-board', 'northbound:tanned-leather']
const filters = {
  All: () => true,
  Gear: (item: ItemDefinition) => !!item.equip,
  Food: (item: ItemDefinition) => item.category === 'food',
  Supplies: (item: ItemDefinition) => !item.equip && item.category !== 'food',
}
type Filter = keyof typeof filters

type Drawer = { kind: 'bag'; filter: Filter } | { kind: 'slot'; slot: SlotKind } | undefined
type Selection =
  | { kind: 'slot'; index: number }
  | { kind: 'worn'; position: Position }
  | { kind: 'own'; part: Part; choice: string }
  | undefined

const short = (id: string) => id.slice(id.indexOf(':') + 1)

/** A square of black paint with a worn edge and a leather-dark bed in it. */
function slab() {
  const n = 256, bed = 21, canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!, data = ctx.createImageData(n, n)
  // Broad dents with a little fray, and bristle marks that run along the edge.
  const random = (i: number) => { const v = Math.sin(i * 127.1) * 43758.55; return v - Math.floor(v) }
  const smooth = (t: number) => { const i = Math.floor(t), f = t - i; return random(i) + (random(i + 1) - random(i)) * f * f * (3 - 2 * f) }
  const wave = (t: number, side: number) => 5.5 * smooth(t / 23 + side * 41) + 3 * smooth(t / 7 + side * 83) + 1.6 * smooth(t / 2.2 + side * 59)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const edges = [x - wave(y, 1), n - 1 - x - wave(y, 2), y - wave(x, 3), n - 1 - y - wave(x, 4)]
    const deep = Math.min(...edges), along = edges.indexOf(deep) < 2 ? y : x
    const inside = Math.min(1, Math.max(0, deep / 2)) * Math.min(1, 0.6 + deep / 16 + 0.35 * smooth(deep / 1.7 + 9) * smooth(along / 31))
    const line = Math.min(x, y, n - 1 - x, n - 1 - y) - bed, grain = 5 * random(x * 3.1 + y * 57.7) + 9 * smooth(x / 9 + 71 * smooth(y / 13))
    // A thin scratched line round the bed, which is lighter above.
    const tone = line < 0 ? 0 : line < 2 ? 34 + 40 * smooth((x + y * 1.7) / 19) : 15 + 17 * (1 - y / n) + grain * 0.8
    data.data.set([3 + tone * 0.94, 5 + tone, 6 + tone * 1.02, 246 * inside], (y * n + x) * 4)
  }
  ctx.putImageData(data, 0, 0)
  return `url("${canvas.toDataURL()}")`
}

export function inventoryPanel(
  bag: Bag,
  options: {
    /** The figure and its sky; without it the frames stand on plain dark. */
    view?: PackView
    appearance?: (panel: HTMLElement, back: () => void, page?: 'Clothes') => void
    wardrobe?: Wardrobe
    changed: () => void
    canOpen: () => boolean
    use?: (slot: number) => boolean
    /** Leaves for another full view. */
    go?: (code: 'KeyM' | 'KeyL') => void
  },
) {
  const { view } = options
  const panel = document.createElement('section')
  panel.id = 'inventory'
  panel.hidden = true
  panel.tabIndex = -1
  panel.setAttribute('aria-label', 'Inventory')
  const ui = document.createElement('div')
  ui.className = 'pack'
  if (view) panel.append(view.canvas)
  panel.append(ui)
  document.body.append(panel)

  let drawer: Drawer
  let selected: Selection
  let message = ''
  let standing: HTMLElement | undefined

  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = '',
    ...inside: (Node | string)[]
  ) => {
    const node = document.createElement(tag)
    if (className) node.className = className
    node.append(...inside)
    return node
  }
  /** `key` finds the same button again after the view is drawn anew. */
  function button(key: string, className: string, click: (event: MouseEvent) => void, ...inside: (Node | string)[]) {
    const b = make('button', className, ...inside)
    b.type = 'button'
    b.dataset.key = key
    b.addEventListener('click', click)
    return b
  }

  const { registry } = bag.inventory
  const defined = (stack: Readonly<ItemStack>) => registry.get(stack.item)
  function pictureOf(stack: Readonly<ItemStack>) {
    const item = defined(stack), finish = finishFor(item.id, stack.variant)
    return (finish && finish !== 'Original' ? view?.finished(item, finish) : undefined) ?? picture(short(item.id))
  }
  /** What shows in the frame of `slot`: the outermost of what is worn there. */
  function outermost(slot: SlotKind): Position | undefined {
    return bag.equipment.entries().map((e) => e.position).filter((p) => p.startsWith(slot + '/'))
      .sort((a, b) => Number(b.split('/')[1]) - Number(a.split('/')[1]))[0]
  }
  /** What he has chosen for `slot`, where his clothes can be changed. */
  function chosenFor(slot: SlotKind): Extract<Selection, { kind: 'own' }> | undefined {
    const part = own[slot]
    return part && options.wardrobe && { kind: 'own', part, choice: options.wardrobe.look[part] }
  }
  const dressedIn = ({ part, choice }: Extract<Selection, { kind: 'own' }>) => options.wardrobe?.look[part] === choice
    && !(part === 'cloak' && bag.equipment.at('cloak/0'))
  /** As it was made, with a dot of its dye on what he has chosen; no cloak shows as a shadow of one. */
  function clothing(part: Part, choice: string) {
    if (choice === 'None') return [picture(shadows.cloak)]
    const look = options.wardrobe!.look, dye = look[part] === choice && look[dyeOf[part]]
    if (!dye || dye === 'Made') return [clothesPicture(part + '-' + choice)]
    const dot = make('i', 'dye')
    dot.title = dye
    dot.style.background = '#' + dyes[dye].toString(16).padStart(6, '0')
    return [clothesPicture(part + '-' + choice), dot]
  }
  const bothHands = () => !!bag.equipment.mainHand()?.equip?.twoHanded

  function openSlot(slot: SlotKind) {
    drawer = { kind: 'slot', slot }
    const position = outermost(slot)
    selected = position ? { kind: 'worn', position } : chosenFor(slot)
    message = ''
    render()
  }
  function openBag(filter: Filter = 'All') {
    drawer = { kind: 'bag', filter }
    selected = undefined
    message = ''
    render()
  }
  function shut() {
    drawer = selected = undefined
    message = ''
    render()
  }

  function done(result: ReturnType<Bag['equipment']['equip']>) {
    message = result.ok ? '' : reasons[result.reason]
    options.changed()
    return result.ok
  }
  function equip() {
    if (selected?.kind !== 'slot') return
    const slot = bag.inventory.at(selected.index) && defined(bag.inventory.at(selected.index)!).equip?.slot
    if (done(bag.equipment.equip(bag.inventory, selected.index)) && slot) {
      const position = outermost(slot)
      selected = position && { kind: 'worn', position }
    } else selected = undefined
    render()
  }
  function unequip() {
    if (selected?.kind !== 'worn') return
    if (done(bag.equipment.unequip(bag.inventory, selected.position))) selected = undefined
    render()
  }
  /** Puts on what he has chosen. A cloak from the bag comes off for another. */
  function dress() {
    if (selected?.kind !== 'own') return
    if (selected.part === 'cloak' && bag.equipment.at('cloak/0') && !done(bag.equipment.unequip(bag.inventory, 'cloak/0'))) return render()
    options.wardrobe?.put(selected.part, selected.choice)
    message = ''
    render()
  }
  function eat() {
    if (selected?.kind !== 'slot') return
    if (!options.use?.(selected.index)) {
      message = 'Stand still on land to eat.'
      render()
      return
    }
    close()
  }

  // --- The frames ----------------------------------------------------------

  function frame(slot: SlotKind) {
    const position = outermost(slot), stack = position && bag.equipment.at(position)
    const label = slotLabel[slot]
    const b = button('slot:' + slot, 'frame', () => (drawer?.kind === 'slot' && drawer.slot === slot ? shut() : openSlot(slot)))
    b.setAttribute('aria-pressed', String(drawer?.kind === 'slot' && drawer.slot === slot))
    let name = 'Empty'
    if (stack) {
      name = defined(stack).name
      b.append(pictureOf(stack))
    } else if (slot === 'offHand' && bothHands()) {
      // A two-handed weapon leaves no hand for a shield.
      const main = bag.equipment.at('mainHand/0')!
      name = `Both hands on the ${defined(main).name}`
      b.classList.add('taken')
      b.append(pictureOf(main))
    } else {
      const mine = chosenFor(slot), bare = !mine || mine.choice === 'None'
      if (mine) name = garment(mine.part, mine.choice).name
      if (bare) b.classList.add('empty')
      b.append(...(bare ? [picture(shadows[slot])] : clothing(mine.part, mine.choice)))
    }
    b.title = `${label}: ${name}`
    b.append(make('span', 'caption', make('small', '', label), name))
    const mark = slot === 'mainHand' ? 'I' : slot === 'offHand' ? 'II' : ''
    return make('div', 'place', b, ...(mark ? [make('span', 'mark', mark)] : []))
  }

  /** A frame with a bar under it: how much is left of what it holds. */
  function supply(key: string, label: string, what: Node, count: number, full: number, parts: number, open: () => void) {
    const bar = make('span', 'bar')
    const filled = count ? Math.max(1, Math.round((Math.min(count, full) / full) * parts)) : 0
    for (let i = 0; i < parts; i++) bar.append(make('i', i < filled ? 'on' : ''))
    const b = button(key, 'frame' + (count ? '' : ' empty'), open, what, bar)
    b.title = `${label}: ${count}`
    b.append(make('span', 'count', String(count)))
    return make('div', 'supply', b, make('span', 'name', label))
  }

  function leftOfAll() {
    const { inventory, equipment } = bag
    const arrows = equipment.at('quiver/0')
    const meals = inventory.entries().reduce((n, { stack }) => n + (serving(stack.item) ? stack.count : 0), 0)
    const node = make('div', 'far far-left',
      supply('quiver', 'Quiver', picture('arrow'), arrows?.count ?? 0, registry.get('northbound:arrow').stack, 10, () => openSlot('quiver')),
      supply('rations', 'Rations', picture('rations'), meals, 6, 6, () => openBag('Food')))
    // Whatever has no frame of its own.
    const framed = new Set<Position>([...sides.flat(), 'quiver' as const].flatMap((slot) => outermost(slot) ?? []))
    const worn = equipment.entries().map((e) => e.position)
    const rest = equipmentRows(worn).filter((p) => worn.includes(p) && !framed.has(p))
    if (rest.length) {
      const also = make('div', 'also')
      for (const position of rest) {
        const stack = equipment.at(position)!
        const b = button('worn:' + position, 'frame', () => {
          drawer = { kind: 'slot', slot: position.split('/')[0] as SlotKind }
          selected = { kind: 'worn', position }
          message = ''
          render()
        }, pictureOf(stack), make('span', 'caption', make('small', '', positionLabel(position)), defined(stack).name))
        b.title = `${positionLabel(position)}: ${defined(stack).name}`
        also.append(b)
      }
      node.append(also)
    }
    return node
  }

  function rightOfAll() {
    const { inventory } = bag
    const b = button('bag', 'diamond', () => (drawer?.kind === 'bag' ? shut() : openBag()), picture('satchel'))
    b.title = 'Bag (B)'
    b.setAttribute('aria-label', 'Bag')
    const counts = make('ul', 'stores')
    for (const id of stores) {
      const row = make('li', '', picture(short(id)), String(inventory.count(id)))
      row.title = registry.get(id).name
      counts.append(row)
    }
    return make('div', 'far far-right', b, make('span', 'name', 'Bag'), make('span', 'room', `${inventory.entries().length} / ${inventory.capacity}`), counts)
  }

  // --- The drawer ----------------------------------------------------------

  function tile(key: string, stack: Readonly<ItemStack>, choice: NonNullable<Selection>, act?: () => void) {
    const b = thing(key, [pictureOf(stack)], defined(stack).name, choice, choice.kind === 'worn', act)
    if (stack.count > 1) b.append(make('span', 'count', String(stack.count)))
    return b
  }
  function thing(key: string, shown: readonly Node[], name: string, choice: NonNullable<Selection>, worn: boolean, act?: () => void) {
    const chosen = () => JSON.stringify(selected) === JSON.stringify(choice)
    const b = button(key, 'slot filled', (event) => {
      // Enter on what is chosen already does what its button says.
      if (event.detail === 0 && chosen()) return act?.()
      if (chosen()) return
      selected = choice
      message = ''
      for (const other of ui.querySelectorAll('.grid [aria-pressed=true]')) other.setAttribute('aria-pressed', 'false')
      b.setAttribute('aria-pressed', 'true')
      ui.querySelector('.detail')?.replaceWith(describe())
    }, ...shown, make('span', 'name', name))
    if (worn) b.append(make('span', 'tag', 'Worn'))
    b.title = name
    b.setAttribute('aria-pressed', String(chosen()))
    if (act) b.addEventListener('dblclick', act)
    return b
  }

  function describe() {
    const box = make('div', 'detail')
    const { inventory, equipment } = bag
    if (selected?.kind === 'own') {
      const { name, about } = garment(selected.part, selected.choice), on = dressedIn(selected)
      box.append(make('div', 'about', make('h3', '', name), make('span', 'facts', about)))
      if (!on && selected.part === 'cloak' && equipment.at('cloak/0')) box.append(make('p', 'hint', 'The cloak you wear goes back in the bag.'))
      if (message) box.append(make('p', 'hint', message))
      if (on && options.appearance && selected.choice !== 'None') box.append(button('dress', 'act', () => openAppearance('Clothes'), 'Choose dye'))
      else if (!on) box.append(button('act', 'act', dress, selected.choice === 'None' ? 'Take off' : 'Wear'))
      return box
    }
    const stack = selected?.kind === 'slot' ? inventory.at(selected.index) : selected?.kind === 'worn' ? equipment.at(selected.position) : undefined
    if (!stack) {
      box.append(make('p', 'hint', message || 'Choose something to look at it.'))
      return box
    }
    const item = defined(stack), worn = selected?.kind === 'worn'
    const about = make('div', 'about', make('h3', '', item.name), make('span', 'facts', [
      item.category[0]!.toUpperCase() + item.category.slice(1),
      stack.count > 1 ? `×${stack.count}` : '',
      `${(item.weight * stack.count).toFixed(1)} kg`,
      item.equip?.twoHanded ? 'two-handed, no shield' : '',
    ].filter(Boolean).join(' · ')))
    if (item.equip?.slot === 'mainHand') {
      const { light, heavy } = weapons[styleFor(item.equip) ?? 'seax']
      const told = (ids: readonly (keyof typeof forms)[]) => [...new Set(ids.map((id) => forms[id].name))].join(', ')
      about.append(make('dl', '', make('dt', '', 'Quick'), make('dd', '', told(light)), make('dt', '', 'Heavy'), make('dd', '', told(heavy))))
    }
    box.append(about)
    const finish = worn && finishFor(item.id, stack.variant)
    if (finish && selected?.kind === 'worn') {
      const { position } = selected, row = make('div', 'finishes')
      row.setAttribute('role', 'group')
      row.setAttribute('aria-label', 'Finish')
      for (const name of finishNames) {
        const b = button('finish:' + name, 'swatch', () => {
          if (!equipment.setVariant(position, name)) return
          options.changed()
          render()
        })
        b.title = name
        b.setAttribute('aria-label', name)
        b.setAttribute('aria-pressed', String(name === finish))
        const [dark, light, wood] = name === 'Original' ? ['#6d2a1d', '#b8954d', '#6b4a2c'] : palettes[name]
        b.style.background = `linear-gradient(135deg, ${dark} 0 38%, ${light} 38% 62%, ${wood} 62%)`
        row.append(b)
      }
      box.append(row)
    }
    if (!worn && item.equip) {
      const off = equipment.at('offHand/0'), main = equipment.mainHand()
      if (item.equip.twoHanded && off) box.append(make('p', 'hint', 'Your off-hand item goes back in the bag.'))
      if (item.equip.slot === 'offHand' && main?.equip?.twoHanded) box.append(make('p', 'hint', `The ${main.name} takes both hands and goes back in the bag.`))
    }
    if (message) box.append(make('p', 'hint', message))
    if (worn) box.append(button('act', 'act', unequip, 'Unequip'))
    else if (item.equip) box.append(button('act', 'act', equip, 'Equip'))
    else if (serving(stack.item) && options.use) box.append(button('act', 'act', eat, 'Eat'))
    return box
  }

  function drawn(open: NonNullable<Drawer>) {
    const { inventory, equipment } = bag
    const node = make('section', 'drawer')
    const title = open.kind === 'bag' ? 'Bag' : slotLabel[open.slot]
    node.setAttribute('aria-label', title)
    const x = button('shut', 'shut', shut, '×')
    x.setAttribute('aria-label', 'Close ' + title)
    const kg = inventory.weight() + equipment.weight()
    node.append(make('div', 'drawer-head', make('h2', '', title), make('span', 'facts', open.kind === 'bag'
      ? `${inventory.entries().length} of ${inventory.capacity} pack spaces · ${kg.toFixed(1)} kg` : 'What you have for it'), x))
    const passes = open.kind === 'bag' ? filters[open.filter] : (item: ItemDefinition) => item.equip?.slot === open.slot
    if (open.kind === 'bag') {
      const row = make('div', 'pack-filters')
      for (const name of Object.keys(filters) as Filter[]) {
        const b = button('filter:' + name, '', () => openBag(name), name)
        b.setAttribute('aria-pressed', String(open.filter === name))
        row.append(b)
      }
      node.append(row)
    }
    const grid = make('div', 'grid')
    if (open.kind === 'slot') {
      for (const { position, stack } of equipment.entries()) {
        if (position.startsWith(open.slot + '/')) grid.append(tile('worn:' + position, stack, { kind: 'worn', position }, unequip))
      }
      const part = options.wardrobe && own[open.slot]
      for (const choice of part ? Object.keys(wardrobe[part]) : []) {
        const mine = { kind: 'own', part: part!, choice } as const
        const b = thing(`own:${part}:${choice}`, clothing(part!, choice), garment(part!, choice).name, mine, dressedIn(mine), dress)
        if (choice === 'None') b.classList.add('none')
        grid.append(b)
      }
    }
    for (const { index, stack } of inventory.entries()) {
      const item = defined(stack)
      if (passes(item)) grid.append(tile('bag:' + index, stack, { kind: 'slot', index }, item.equip ? equip : undefined))
    }
    const nothing = open.kind === 'slot' ? 'Nothing in your bag goes here.' : inventory.entries().length ? 'No items in this group.' : 'Your bag is empty.'
    const alone = open.kind === 'slot' && !(options.wardrobe && own[open.slot]) && !inventory.entries().some(({ stack }) => passes(defined(stack)))
    node.append(make('div', 'shelf', grid, ...(alone || !grid.childElementCount ? [make('p', 'hint', nothing)] : [])), describe())
    return node
  }

  // --- The whole view ------------------------------------------------------

  function key(name: string, label: string, act?: () => void) {
    const inside = [make('kbd', '', name), label]
    return act ? button('key:' + name, 'key', act, ...inside) : make('span', 'key', ...inside)
  }
  function openAppearance(page?: 'Clothes') {
    drawer = selected = undefined
    panel.classList.remove('open')
    panel.classList.add('dressing')
    if (view) view.alone = true
    const room = make('div', 'dress')
    options.appearance?.(room, shut, page)
    ui.replaceChildren(top('Appearance'), room)
    measure()
  }
  function hideGear() {
    if (!view) return
    view.bare = !view.bare
    render()
  }

  function top(current: string) {
    const tabs = make('div', 'tabs')
    tabs.setAttribute('role', 'navigation')
    tabs.setAttribute('aria-label', 'Views')
    const tab = (label: string, act: () => void, key = '') => {
      const b = button('tab:' + label, 'tab', act, label, ...(key ? [make('kbd', '', key)] : []))
      b.setAttribute('aria-label', label)
      if (label === current) b.setAttribute('aria-current', 'page')
      tabs.append(b)
    }
    tab('Inventory', shut)
    if (options.appearance) tab('Appearance', () => openAppearance())
    if (options.go) {
      tab('Map', () => leave('KeyM'), 'M')
      tab('Journal', () => leave('KeyL'), 'L')
    }
    const closing = button('close', 'closing', close, '×')
    closing.setAttribute('aria-label', 'Close')
    return make('div', 'top', tabs, closing)
  }

  function render() {
    const focused = document.activeElement instanceof HTMLElement && ui.contains(document.activeElement) ? document.activeElement.dataset.key : undefined
    const scrolled = ui.querySelector('.shelf')?.scrollTop ?? 0
    panel.classList.remove('dressing')
    panel.classList.toggle('open', !!drawer)
    if (view) view.alone = false
    const kg = bag.inventory.weight() + bag.equipment.weight()
    standing = make('div', 'standing', make('div', 'carried', make('small', '', 'Carried'), make('strong', '', kg.toFixed(1)), make('span', '', 'kg')))
    turnable(standing)
    const [left, right] = sides.map((slots, i) => make('div', 'side ' + (i ? 'right' : 'left'), ...slots.map(frame)))
    // The frames of both sides are one list of what is worn.
    const stage = make('div', 'stage', leftOfAll(), make('div', 'worn', left!, standing, right!), rightOfAll())
    const keys = make('div', 'keys',
      key('Esc', 'Back', back),
      key('B', drawer?.kind === 'bag' ? 'Close bag' : 'Bag', () => (drawer?.kind === 'bag' ? shut() : openBag())),
      ...(view ? [key('H', view.bare ? 'Show gear' : 'Hide gear', hideGear)] : []),
      make('span', 'gap'),
      key('↑ ↓ ← →', 'Choose'), key('Enter', 'Open'), ...(view ? [key('Drag', 'Turn')] : []))
    ui.replaceChildren(top('Inventory'), stage, ...(drawer ? [drawn(drawer)] : []), keys)
    const shelf = ui.querySelector('.shelf')
    if (shelf) shelf.scrollTop = scrolled
    measure()
    const again = focused && [...ui.querySelectorAll<HTMLElement>('[data-key]')].find((node) => node.dataset.key === focused)
    if (again) again.focus({ preventScroll: true })
    else if (focused) panel.focus({ preventScroll: true })
  }

  /** Tells the view where he stands. */
  function measure() {
    if (panel.hidden || !view) return
    const box = (standing?.isConnected ? standing : ui).getBoundingClientRect(), bar = ui.querySelector('.top')!.getBoundingClientRect()
    view.stand({ middle: box.left + box.width / 2, wide: box.width, top: bar.bottom })
  }
  window.addEventListener('resize', measure)

  function turnable(node: HTMLElement) {
    if (!view) return
    let at: number | undefined, speed = 0, when = 0
    node.addEventListener('pointerdown', (e) => {
      at = e.clientX
      speed = 0
      when = e.timeStamp
      node.setPointerCapture(e.pointerId)
    })
    node.addEventListener('pointermove', (e) => {
      if (at === undefined) return
      const by = (e.clientX - at) * 0.0085, dt = Math.max(0.004, (e.timeStamp - when) / 1000)
      view.turn(by)
      speed = speed * 0.6 + (by / dt) * 0.4
      at = e.clientX
      when = e.timeStamp
    })
    for (const end of ['pointerup', 'pointercancel'] as const) node.addEventListener(end, (e) => {
      if (at !== undefined && e.timeStamp - when < 60) view.release(speed)
      at = undefined
    })
  }

  /** To the nearest button that way. */
  function step(x: number, y: number) {
    const all = [...ui.querySelectorAll<HTMLElement>('button')].filter((b) => b.getClientRects().length)
    const now = document.activeElement instanceof HTMLElement && ui.contains(document.activeElement) ? document.activeElement : undefined
    if (!now) return (ui.querySelector<HTMLElement>('.drawer .grid button') ?? ui.querySelector<HTMLElement>('.frame'))?.focus()
    const middle = (node: Element) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const }
    const [fromX, fromY] = middle(now)
    let best: HTMLElement | undefined, least = Infinity
    for (const b of all) {
      const [toX, toY] = middle(b), along = (toX - fromX) * x + (toY - fromY) * y, across = Math.abs((toX - fromX) * y) + Math.abs((toY - fromY) * x)
      if (b === now || along < 6) continue
      const far = along + across * 2.6
      if (far < least) [best, least] = [b, far]
    }
    best?.focus()
  }

  function open() {
    drawer = selected = undefined
    message = ''
    if (view) view.bare = false
    panel.hidden = false
    if (!panel.style.getPropertyValue('--slab')) panel.style.setProperty('--slab', slab())
    render()
    view?.show()
    panel.focus({ preventScroll: true })
  }

  function close() {
    panel.hidden = true
    if (view) view.bare = false
    view?.hide()
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  }
  /** Out of the drawer first, then out of the view. */
  function back() {
    if (panel.classList.contains('dressing') || drawer) shut()
    else close()
  }
  function leave(code: 'KeyM' | 'KeyL') {
    close()
    options.go?.(code)
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (panel.hidden) {
        if (e.code === 'KeyI' && !e.repeat && options.canOpen()) {
          e.preventDefault()
          open()
        }
        return
      }
      if (e.code === 'Tab' || /^F\d+$/.test(e.code)) return
      e.stopImmediatePropagation()
      // The browser presses the button that has the focus.
      if (e.target instanceof HTMLButtonElement && panel.contains(e.target) &&
          (e.code === 'Space' || e.code === 'Enter')) return
      e.preventDefault()
      const ways: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }
      const dressing = panel.classList.contains('dressing')
      if (ways[e.code]) step(...ways[e.code]!)
      else if (e.repeat) return
      else if (e.code === 'KeyI') close()
      else if (e.code === 'Escape') back()
      else if ((e.code === 'KeyM' || e.code === 'KeyL') && options.go) leave(e.code)
      else if (dressing) return
      else if (e.code === 'KeyB') drawer?.kind === 'bag' ? shut() : openBag()
      else if (e.code === 'KeyH') hideGear()
    },
    { capture: true },
  )

  return {
    get active() {
      return !panel.hidden
    },
    close,
    /** Re-draws after the bag changed elsewhere (e.g. a loaded save). */
    refresh() {
      if (!panel.hidden && !panel.classList.contains('dressing')) render()
    },
  }
}
