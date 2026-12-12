import type { Season } from '../simulation/calendar.ts'
export const conditions = {
  Clear: [0, 0, 0, 0, 0.18],
  Cloudy: [0.78, 0.07, 0, 0, 0.42],
  Mist: [0.58, 1, 0, 0, 0.08],
  Rain: [0.85, 0.32, 0.48, 0, 0.5],
  Downpour: [0.96, 0.54, 1, 0, 0.77],
  Snow: [0.8, 0.45, 0, 0.88, 0.35],
  Storm: [1, 0.65, 1, 0, 1],
} as const
export type Sky = keyof typeof conditions
const sequence: Sky[] = [
  'Clear',
  'Cloudy',
  'Rain',
  'Downpour',
  'Storm',
  'Rain',
  'Mist',
  'Clear',
  'Cloudy',
  'Mist',
]
export function forecast(t: number, season: Season, y: number) {
  const current = sequence[Math.floor(t / 85) % sequence.length]!
  return (season === 'winter' || y > 95) && conditions[current][2] > 0
    ? 'Snow'
    : current
}
export class Climate {
  values: number[] = [...conditions.Clear]
  wet = 0
  advance(target: Sky, dt: number, manual: boolean) {
    const mix = 1 - Math.exp(-dt * (manual ? 1.35 : 0.12))
    conditions[target].forEach((v, i) => {
      this.values[i]! += (v - this.values[i]!) * mix
    })
    this.wet +=
      (this.values[2]! - this.wet) *
      (1 - Math.exp(-dt * (this.values[2]! > this.wet ? 0.45 : 0.029)))
  }
}
