// What a phone or tablet starts with, and a governor that steps the picture
// down when the frame rate stays low. Both are pure so they can be tested.

export type Device = {
  /** A finger is the main pointer: (hover: none) and (pointer: coarse). */
  coarse: boolean
  width: number
  height: number
}

export type Start = {
  quality: 'Low' | 'Medium' | 'High' | 'Ultra'
  /** Ambient shadows and glow (the post-processing pass). */
  effects: boolean
}

/** The settings a device starts with before the player has chosen any. */
export function startingSettings({ coarse, width, height }: Device): Start {
  if (!coarse) return { quality: 'High', effects: true }
  // A phone is under 600 CSS px on its short side; a tablet is above.
  return Math.min(width, height) < 600
    ? { quality: 'Low', effects: false }
    : { quality: 'Medium', effects: false }
}

/** One step down: effects first, then the quality profile. */
export function stepDown(now: Start): Start | undefined {
  if (now.effects) return { ...now, effects: false }
  if (now.quality === 'Ultra' || now.quality === 'High')
    return { ...now, quality: now.quality === 'Ultra' ? 'High' : 'Medium' }
  if (now.quality === 'Medium') return { ...now, quality: 'Low' }
  return undefined
}

/**
 * Watches frame times. When the average frame rate over a window stays under
 * the floor it asks for one step down, then waits for the next window so a
 * change can show its effect. It ignores the first seconds (shader compiles)
 * and windows with a long stall (a tab switch or a loading hitch).
 */
export function governor(
  options: { floor?: number; window?: number; warmup?: number } = {},
) {
  const floor = options.floor ?? 24
  const span = options.window ?? 4
  let warmup = options.warmup ?? 6
  let frames = 0
  let elapsed = 0
  let stalled = false
  return {
    /** Feed each frame's seconds; true when it is time to step down. */
    frame(dt: number) {
      if (warmup > 0) {
        warmup -= dt
        return false
      }
      if (dt > 0.5) stalled = true
      frames++
      elapsed += dt
      if (elapsed < span) return false
      const slow = !stalled && frames / elapsed < floor
      frames = elapsed = 0
      stalled = false
      return slow
    },
    /** After a step the picture changes; give it a moment before judging. */
    settle(seconds = 2) {
      warmup = seconds
      frames = elapsed = 0
      stalled = false
    },
  }
}
