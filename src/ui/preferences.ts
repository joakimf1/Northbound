import { startingSettings, stepDown, type Start } from '../core/device.ts'

const key = 'northbound.view.v1'

export function preferences() {
  const profile = document.querySelector<HTMLSelectElement>('#quality')!
  const framing = document.querySelector<HTMLSelectElement>('#framing')!
  const fov = document.querySelector<HTMLInputElement>('#fov')!
  const music = document.querySelector<HTMLInputElement>('#music')!
  const flags = ['effects', 'sway', 'sound', 'ambience'].map((id) =>
    document.querySelector<HTMLInputElement>('#' + id)!,
  )
  // Graphics and effects follow the device until the player picks them
  // themselves (chosen); the governor may lower them from there (tuned).
  let chosen = false
  let tuned = false
  let programmatic = false
  const effects = flags[0]!
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    chosen =
      typeof saved?.chosen === 'boolean'
        ? saved.chosen
        : // A save from before this existed: a changed value was a choice.
          (saved?.quality !== undefined && saved.quality !== 'High') ||
          saved?.effects === false
    tuned = !chosen && saved?.tuned === true
    if (!chosen) {
      const start = startingSettings({
        coarse: matchMedia('(hover: none) and (pointer: coarse)').matches,
        width: innerWidth,
        height: innerHeight,
      })
      profile.value = start.quality
      effects.checked = start.effects
    }
    if (
      (chosen || tuned) &&
      Array.from(profile.options).some((o) => o.value === saved?.quality)
    )
      profile.value = saved.quality
    if (['0', '1', '-1'].includes(saved?.framing)) framing.value = saved.framing
    if (Number.isFinite(saved?.fov)) fov.valueAsNumber = saved.fov
    if (Number.isFinite(saved?.music)) music.valueAsNumber = saved.music
    for (const flag of flags)
      if (
        typeof saved?.[flag.id] === 'boolean' &&
        (flag !== effects || chosen || tuned)
      )
        flag.checked = saved[flag.id]
  } catch {
    /* Storage may be unavailable on file URLs. */
  }
  function save() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          quality: profile.value,
          framing: framing.value,
          fov: fov.valueAsNumber,
          music: music.valueAsNumber,
          chosen,
          tuned,
          ...Object.fromEntries(flags.map((f) => [f.id, f.checked])),
        }),
      )
    } catch {
      /* Keep the current session usable in private browsing. */
    }
  }
  for (const input of [profile, framing, fov, music, ...flags])
    input.addEventListener('change', () => {
      if (!programmatic && (input === profile || input === effects)) {
        chosen = true
        tuned = false
      }
      save()
    })
  /** One step down (effects, then graphics) until the player has chosen. */
  function lower() {
    if (chosen) return false
    const next = stepDown({
      quality: profile.value as Start['quality'],
      effects: effects.checked,
    })
    if (!next) return false
    programmatic = true
    tuned = true
    profile.value = next.quality
    effects.checked = next.effects
    profile.dispatchEvent(new Event('change'))
    effects.dispatchEvent(new Event('change'))
    programmatic = false
    return true
  }
  const full = document.querySelector<HTMLButtonElement>('#fullscreen')!
  full.hidden = !document.fullscreenEnabled
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      full.textContent = 'Fullscreen unavailable'
    }
  }
  document.addEventListener('fullscreenchange', () => {
    full.textContent = document.fullscreenElement
      ? 'Exit fullscreen'
      : 'Fullscreen'
  })
  const hide = document.querySelector<HTMLButtonElement>('#hide')!
  function toggle() {
    if (!document.body.classList.contains('clean') && !document.querySelector<HTMLElement>('#settings')!.hidden)
      document.querySelector<HTMLButtonElement>('#view-close')!.click()
    document.body.classList.toggle('clean')
  }
  hide.onclick = toggle
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
    if (
      e.code === 'KeyU' ||
      (e.code === 'Escape' && document.body.classList.contains('clean'))
    )
      toggle()
  })
  return { save, lower }
}
