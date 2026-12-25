// The modal panels. While one is open the traveller stands still and world
// keys (F at a door, the boat controls, road work) do nothing. Each panel
// registers once; callers ask `anyOpen()`, naming any panel that may stay
// open, instead of repeating the list.

/** Every modal panel, by the name main.ts registers it under. */
export const panelNames = [
  'talking',
  'belongings',
  'menu',
  'map',
  'holding',
  'trading',
  'notebook',
  'arrival',
  'voyage',
] as const

export type PanelName = (typeof panelNames)[number]

export class Panels {
  private readonly open = new Map<PanelName, () => boolean>()

  /** `isOpen` may refer to a panel that loads later (the conversation). */
  register(name: PanelName, isOpen: () => boolean) {
    if (this.open.has(name)) throw new Error(`Panel ${name} is registered twice`)
    this.open.set(name, isOpen)
  }

  /** Whether any registered panel is open, apart from those named. */
  anyOpen(...except: PanelName[]) {
    for (const [name, isOpen] of this.open)
      if (!except.includes(name) && isOpen()) return true
    return false
  }

  /** Names that were never registered: one forgotten would never block play. */
  missing(): PanelName[] {
    return panelNames.filter((name) => !this.open.has(name))
  }
}
