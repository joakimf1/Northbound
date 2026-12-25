// The name of the place, shown for a moment as the traveller comes to it and
// then gone. Going back and forth over a border does not call it up again and
// again.
/** Real seconds before the same name may show again. */
export const nameRests = 90

/** Pure part: which name to show now, if any. */
export class Arrivals {
  private at = ''
  private readonly told = new Map<string, number>()
  /** `now` in seconds. Returns the name on the step it should appear. */
  enter(name: string, now: number) {
    if (name === this.at) return
    this.at = name
    if (now - (this.told.get(name) ?? -Infinity) < nameRests) return
    this.told.set(name, now)
    return name
  }
  /** A new game or a loaded one tells the name of where it begins. */
  forget() {
    this.at = ''
    this.told.clear()
  }
}

export function placeName() {
  const header = document.querySelector<HTMLElement>('body > header')!
  const title = header.querySelector('h1')!
  const arrivals = new Arrivals()
  return {
    forget: () => arrivals.forget(),
    /** Every frame of play; not while a menu or a sheet is up. */
    update(name: string, seconds: number, announce = true) {
      if (title.textContent !== name) title.textContent = name
      if (!announce || !arrivals.enter(name, seconds)) return
      header.animate(
        [{ opacity: 0 }, { opacity: 0.95, offset: 0.16 }, { opacity: 0.95, offset: 0.6 }, { opacity: 0 }],
        { duration: 4600, easing: 'ease-in-out' },
      )
    },
  }
}
