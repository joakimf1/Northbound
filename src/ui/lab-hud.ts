import type { CharacterController } from '../characters/controller.ts'
import type { DesktopInput } from '../input/desktop.ts'

/** Character readout for the lab. Updates a few times per second. */
export function createLabHud(element: HTMLElement) {
  let elapsed = 0
  return (dt: number, hero: CharacterController, input: DesktopInput) => {
    elapsed += dt
    if (elapsed < 0.1) return
    elapsed = 0
    const { x, y, z } = hero.position
    const flag = (on: boolean) => (on ? 'on' : 'off')
    element.textContent = [
      'Temporary capsule avatar',
      hero.gait + ' · ' + hero.speed.toFixed(1) + ' m/s',
      (hero.state.grounded ? 'grounded' : 'in air') +
        ' · auto-run ' +
        flag(input.autoRun) +
        ' · walk ' +
        flag(input.walk),
      [x, y, z].map((v) => (Math.abs(v) < 0.005 ? 0 : v).toFixed(2)).join(' '),
    ].join('\n')
  }
}
