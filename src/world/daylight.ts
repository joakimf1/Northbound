import * as T from 'three'
import { WorldClock, secondsAt, type Season } from '../simulation/calendar.ts'

const up = new T.Vector3(0, 1, 0)
export function celestialDirection(v: { x: number; y: number; z: number }) {
  return new T.Vector3(v.x, v.y, v.z).applyAxisAngle(up, 0.98)
}
export const day = { value: 1 },
  lamps = { value: 1 },
  rays = { value: 1 }
export function sunLevels(elevation: number) {
  return {
    daylight: T.MathUtils.smoothstep(elevation, -9, 9),
    lamps: 1 - T.MathUtils.smoothstep(elevation, 1, 14),
    direct: T.MathUtils.smoothstep(elevation, -0.5, 6),
    warmth: 1 - T.MathUtils.smoothstep(elevation, 3, 26),
  }
}
export function dayControls() {
  const clock = new WorldClock({ seconds: 7.75 * 3600 })
  const hour = document.querySelector<HTMLInputElement>('#hour')!
  const label = document.querySelector('#hour-label')!
  const season = document.querySelector<HTMLSelectElement>('#season')!
  const speed = document.querySelector<HTMLSelectElement>('#rate')!
  function sync() {
    const d = clock.date
    const value = d.hour * 60 + d.minute
    const text =
      String(d.hour).padStart(2, '0') + ':' + String(d.minute).padStart(2, '0')
    if (label.textContent !== text) label.textContent = text
    if (hour.valueAsNumber !== value) hour.valueAsNumber = value
    if (season.value !== d.season) season.value = d.season
  }
  function seek() {
    const minute = hour.valueAsNumber
    clock.state.seconds = secondsAt({
      ...clock.date,
      season: season.value as Season,
      hour: Math.floor(minute / 60),
      minute: minute % 60,
    })
    sync()
  }
  hour.oninput = seek
  season.onchange = seek
  speed.onchange = () => {
    clock.state.timeScale = Number(speed.value)
  }
  sync()
  return { clock, sync }
}
