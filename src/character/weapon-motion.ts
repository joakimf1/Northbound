import type { EquipSpec } from '../items/definitions.ts'

// Multipliers for anticipation, contact and recovery, in clip space. The
// strike owns the clock, so the moving edge and its hit window stay aligned.
const rates = {
  seax: [1, 1, 1],
  sword: [1.04, 1.09, 1.08],
  axe: [0.88, 1.06, 0.97],
  dane: [0.82, 1.04, 0.94],
  spear: [1.03, 1.12, 1.04],
  longSpear: [0.94, 1.06, 0.96],
} as const

export type Style = Exclude<keyof typeof rates, 'seax'>

export function styleFor(spec?: EquipSpec): Style | undefined {
  switch (spec?.family) {
    case 'sword':
      return 'sword'
    case 'axe':
      return 'axe'
    case 'twoHandedAxe':
      return 'dane'
    case 'spear':
      return spec.twoHanded ? 'longSpear' : 'spear'
  }
}

// Spend the remainder of a coarse frame in the next phase at its own rate.
export function advanceStroke(
  style: Style | undefined,
  time: number,
  step: number,
  hit: readonly [number, number],
  heavy: boolean,
) {
  const [wind, cut, finish] = rates[style ?? 'seax']
  for (const [end, rate] of [
    [hit[0], wind * (heavy ? 0.78 : 1)],
    [hit[1], cut],
  ] as const) {
    if (time >= end) continue
    const need = (end - time) / rate
    if (step <= need) return time + step * rate
    time = end
    step -= need
  }
  return time + step * finish
}
