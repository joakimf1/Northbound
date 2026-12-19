// Accessibility settings kept by the browser, across saves: rebound keys,
// the size of the interface, captions for sounds, the objective line and tips. Parsing is forgiving:
// anything unreadable falls back to the defaults.
import { clean, type Bindings } from './keymap.ts'

export const scales = [0.85, 1, 1.15, 1.3, 1.5] as const
export type Scale = (typeof scales)[number]

export interface Settings {
  keys: Bindings
  /** Multiplies the size of menus, panels, hints and toasts. */
  scale: Scale
  /** Shows a short line for sounds: blows, the forge, the falls. */
  captions: boolean
  /** Shows the first day's objective line under the compass (src/npc/first-day.ts). */
  objectives: boolean
  /** Shows a tip the first time something happens (src/npc/tips.ts). */
  tips: boolean
}

export const defaults: Settings = { keys: {}, scale: 1, captions: false, objectives: true, tips: true }
const storageKey = 'northbound.settings.v1'

export function parseSettings(text: string | null): Settings {
  let value: unknown
  try {
    value = JSON.parse(text ?? '{}')
  } catch {
    return { ...defaults }
  }
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return {
    keys: clean(v.keys),
    scale: scales.includes(v.scale as Scale) ? (v.scale as Scale) : 1,
    captions: v.captions === true,
    objectives: v.objectives !== false,
    tips: v.tips !== false,
  }
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(storageKey))
  } catch {
    return { ...defaults }
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings))
  } catch {
    // Private modes may refuse storage; the settings last this visit.
  }
}

/** Applies the interface size to the page. */
export function applyScale(scale: Scale) {
  document.documentElement.style.setProperty('--ui-scale', String(scale))
  document.documentElement.classList.toggle('ui-scaled', scale !== 1)
}
