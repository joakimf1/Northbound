import { previews, type Preview } from '../character/animation.ts'

export function labPanel(teleport: () => void, clear: () => void) {
  const settings = document.querySelector<HTMLElement>('#settings')!
  const view = document.querySelector<HTMLButtonElement>('#view')!
  view.onclick = () => {
    settings.hidden = !settings.hidden
    view.setAttribute('aria-expanded', String(!settings.hidden))
  }
  const select = document.querySelector<HTMLSelectElement>('#pose')!
  const freeze = document.querySelector<HTMLButtonElement>('#freeze')!
  const guide = document.querySelector<HTMLButtonElement>('#guide')!
  const help = document.querySelector<HTMLElement>('#help')!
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
  guide.onclick = () => {
    help.hidden = !help.hidden
    guide.setAttribute('aria-expanded', String(!help.hidden))
    if (help.hidden) live()
  }
  document.querySelector('#lab')!.addEventListener('click', teleport)
  document
    .querySelectorAll('button')
    .forEach((button) => button.addEventListener('click', () => button.blur()))
  return {
    live,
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
