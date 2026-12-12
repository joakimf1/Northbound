// World time: a pausable game clock, the calendar derived from it, and the sun
// position for lighting. Pure simulation; rendering reads `sunDirection`.
//
// Proposed balance from GAME_DESIGN.md, to be tuned in playtests:
// 48 real minutes per game day, 30 days per season, 4 seasons, 120 days a year.

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
export type Season = (typeof SEASONS)[number]

export interface CalendarConfig {
  /** Real seconds for one full game day at time scale 1. */
  realSecondsPerDay: number
  daysPerSeason: number
  /** Degrees north. Western Norwegian fjords lie near 61°. */
  latitude: number
  /** Maximum solar declination in degrees (Earth: 23.44). */
  axialTilt: number
}

export const defaultCalendar: CalendarConfig = {
  realSecondsPerDay: 48 * 60,
  daysPerSeason: 30,
  latitude: 61,
  axialTilt: 23.44,
}

export const SECONDS_PER_DAY = 24 * 60 * 60

export interface GameDate {
  /** Starts at 1. */
  year: number
  season: Season
  /** Starts at 1. */
  dayOfSeason: number
  /** Starts at 1. */
  dayOfYear: number
  /** Whole days since the start of year 1. */
  dayNumber: number
  hour: number
  minute: number
  /** 0 at midnight to 1 at the next midnight. */
  dayFraction: number
}

/** Serializable clock state, stored in saves. */
export interface CalendarState {
  /** Game seconds since year 1, spring, day 1, 00:00. */
  seconds: number
  /** Multiplier on top of the configured day length. 0 pauses. */
  timeScale: number
}

export function daysPerYear(config = defaultCalendar) {
  return config.daysPerSeason * SEASONS.length
}

export function dateOf(seconds: number, config = defaultCalendar): GameDate {
  const totalDays = seconds / SECONDS_PER_DAY
  const dayNumber = Math.floor(totalDays)
  const dayFraction = totalDays - dayNumber
  const yearLength = daysPerYear(config)
  const year = Math.floor(dayNumber / yearLength) + 1
  const dayIndex = dayNumber - (year - 1) * yearLength
  const seasonIndex = Math.floor(dayIndex / config.daysPerSeason)
  const minutes = Math.floor(dayFraction * 24 * 60 + 1e-6)
  return {
    year,
    season: SEASONS[seasonIndex]!,
    dayOfSeason: dayIndex - seasonIndex * config.daysPerSeason + 1,
    dayOfYear: dayIndex + 1,
    dayNumber,
    hour: Math.floor(minutes / 60),
    minute: minutes % 60,
    dayFraction,
  }
}

/** Game seconds at the start of the given date and time. */
export function secondsAt(
  date: {
    year: number
    season: Season
    dayOfSeason: number
    hour?: number
    minute?: number
  },
  config = defaultCalendar,
) {
  const season = SEASONS.indexOf(date.season)
  if (season < 0) throw new Error('Unknown season: ' + date.season)
  if (date.dayOfSeason < 1 || date.dayOfSeason > config.daysPerSeason) {
    throw new Error('Day out of range: ' + date.dayOfSeason)
  }
  const days =
    (date.year - 1) * daysPerYear(config) +
    season * config.daysPerSeason +
    date.dayOfSeason -
    1
  return (
    days * SECONDS_PER_DAY + (date.hour ?? 0) * 3600 + (date.minute ?? 0) * 60
  )
}

export function formatDate(date: GameDate) {
  const season = date.season[0]!.toUpperCase() + date.season.slice(1)
  const time =
    String(date.hour).padStart(2, '0') +
    ':' +
    String(date.minute).padStart(2, '0')
  return `Day ${date.dayOfSeason} of ${season}, Year ${date.year}, ${time}`
}

export interface Sun {
  /**
   * Unit vector toward the sun in world space: +X east, +Y up, -Z north.
   * Lighting may rotate it to match a map's orientation.
   */
  direction: { x: number; y: number; z: number }
  /** Degrees above the horizon; negative below. */
  elevation: number
  /** 0 at night, 1 in daylight, smooth through civil twilight. */
  daylight: number
}

/**
 * Sun position from a simple solar model. The year starts at the spring
 * equinox, so declination peaks mid-summer and bottoms out mid-winter.
 */
export function sunAt(seconds: number, config = defaultCalendar): Sun {
  const yearSeconds = daysPerYear(config) * SECONDS_PER_DAY
  const yearPhase =
    (((seconds % yearSeconds) + yearSeconds) % yearSeconds) / yearSeconds
  const rad = Math.PI / 180
  const declination = config.axialTilt * rad * Math.sin(2 * Math.PI * yearPhase)
  const dayPhase =
    (((seconds % SECONDS_PER_DAY) + SECONDS_PER_DAY) % SECONDS_PER_DAY) /
    SECONDS_PER_DAY
  const hourAngle = (dayPhase - 0.5) * 2 * Math.PI
  const lat = config.latitude * rad
  const east = -Math.cos(declination) * Math.sin(hourAngle)
  const north =
    Math.sin(declination) * Math.cos(lat) -
    Math.cos(declination) * Math.sin(lat) * Math.cos(hourAngle)
  const up =
    Math.sin(lat) * Math.sin(declination) +
    Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle)
  const elevation = Math.asin(Math.max(-1, Math.min(1, up))) / rad
  const t = Math.max(0, Math.min(1, (elevation + 6) / 12))
  return {
    direction: { x: east, y: up, z: -north },
    elevation,
    daylight: t * t * (3 - 2 * t),
  }
}

/** Fixed-step game clock. Advance it from the simulation tick. */
export class WorldClock {
  private readonly config: CalendarConfig
  readonly state: CalendarState

  constructor(state?: Partial<CalendarState>, config = defaultCalendar) {
    if (!(config.realSecondsPerDay > 0)) throw new Error('Invalid day length')
    this.config = config
    this.state = {
      // Proposed start: first morning of spring, year 1.
      seconds: state?.seconds ?? 6 * 3600,
      timeScale: state?.timeScale ?? 1,
    }
  }

  /** Game seconds that pass per real second. */
  get rate() {
    return (
      (SECONDS_PER_DAY / this.config.realSecondsPerDay) * this.state.timeScale
    )
  }

  step(realSeconds: number) {
    this.state.seconds += Math.max(0, realSeconds) * this.rate
  }

  /** Jumps forward, for example when sleeping or using time compression. */
  skip(gameSeconds: number) {
    if (gameSeconds < 0) throw new Error('Time cannot run backwards')
    this.state.seconds += gameSeconds
  }

  get date() {
    return dateOf(this.state.seconds, this.config)
  }

  get sun() {
    return sunAt(this.state.seconds, this.config)
  }

  snapshot(): CalendarState {
    return { ...this.state }
  }
}
