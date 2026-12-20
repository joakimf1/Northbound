export type HitZone = 'head' | 'body' | 'legs'
export function hitZone(height: number): HitZone {
  return height >= 1.42 ? 'head' : height < .87 ? 'legs' : 'body'
}

// Positive yaw faces left. A timed catch is narrower than a passive block.
export function guardCovers(yaw: number, bearing: number, timed: boolean) {
  const angle=bearing-yaw
  return Math.cos(angle)>Math.cos(timed ? .85 : 1.2)
}
