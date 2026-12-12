import { SECONDS_PER_DAY } from '../simulation/calendar.ts'

export const sigrid = 'ravnhavn:npc/farmer-woman'
export const asmund = 'ravnhavn:npc/merchant'
export const farmHome = { x: -9.55, z: 42.38 }
export const farmWork = { x: -6.55, z: 43.12 }
export const stall = { x: 2.4, z: 16.4 }

// The bank-side lane and the widening just behind the market canopy.
const outbound = [
  { x: -7.4, z: 39.8 },
  { x: -4.7, z: 34.5 },
  { x: -1.3, z: 28 },
  { x: -0.25, z: 23 },
  { x: 1, z: 19.1 },
] as const
export const farmRoute = [
  farmHome,
  farmWork,
  ...outbound,
  stall,
  ...outbound.toReversed(),
]
export const marketStop = outbound.length + 2

export function dailyFarmStop(worldSeconds: number) {
  const hour = (worldSeconds % SECONDS_PER_DAY) / 3600
  return hour >= 16 || hour < 8 ? 0 : hour < 11 ? 1 : marketStop
}
