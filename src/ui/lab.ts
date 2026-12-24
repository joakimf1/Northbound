// The View panel (graphics, camera, time and weather, and a pose to look at),
// opened from the pause menu while the world runs on behind it, and the
// traveller's gait beside the figures of F3.
import { previews, type Preview } from '../character/animation.ts'

export function labPanel(teleport: () => void, clear: () => void) {
  const settings = document.querySelector<HTMLElement>('#settings')!
  const select = document.querySelector<HTMLSelectElement>('#pose')!
  const freeze = document.querySelector<HTMLButtonElement>('#freeze')!
  const motion = document.querySelector<HTMLElement>('#motion')!
  for (const name of previews) select.add(new Option(name, name))
  let paused = false
  function pause(value: boolean) {
    paused = value
    freeze.textContent = value ? 'Resume pose' : 'Pause pose'
    freeze.disabled = select.value === 'Live'
  }
  function live() {
    select.value = 'Live'
    pause(false)
  }
  live()
  select.onchange = () => {
    clear()
    pause(false)
    select.blur()
  }
  freeze.onclick = () => pause(!paused)
  function close() {
    settings.hidden = true
    live()
  }
  document.querySelector<HTMLButtonElement>('#view-close')!.onclick = close
  // Escape closes the panel first and opens the pause menu next time.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Escape' || settings.hidden) return
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    },
    { capture: true },
  )
  document.querySelector('#lab')!.addEventListener('click', teleport)
  document
    .querySelectorAll('button')
    .forEach((button) => button.addEventListener('click', () => button.blur()))
  return {
    live,
    open() {
      settings.hidden = false
    },
    close,
    get preview() {
      return select.value as Preview
    },
    get paused() {
      return paused
    },
    show(value: string) {
      if (motion.textContent !== value) motion.textContent = value
    },
  }
}
