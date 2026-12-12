// Synthesized combat sounds: a blade's swing, a strike on straw, a hit on a
// body and a blow caught on a shield. Like the footsteps (steps.ts) they are
// made from noise and decaying tones once, then replayed with a little
// variation; nothing is downloaded. Off when the Sound setting is off.

export type CombatSound = 'swing' | 'straw' | 'hit' | 'block'

/** Seeded noise so the generated sounds are the same on every load. */
function noise(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s / 2 ** 32) * 2 - 1
  }
}

/** The samples for one sound at `rate` samples per second. */
export function combatWave(kind: CombatSound, rate: number, variant = 0) {
  const length = { swing: 0.3, straw: 0.32, hit: 0.26, block: 0.3 }[kind]
  const data = new Float32Array(Math.ceil(length * rate))
  const random = noise(17 + variant * 101 + kind.length * 7)
  let low = 0,
    band = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const n = random()
    if (kind === 'swing') {
      // Air past a blade: filtered noise that swells and passes.
      const cut = 0.05 + 0.35 * Math.exp(-(((t - 0.12) / 0.06) ** 2))
      low += cut * (n - low)
      band += 0.5 * (low - band)
      data[i] = (low - band) * 2.2 * Math.exp(-(((t - 0.12) / 0.07) ** 2))
    } else if (kind === 'straw') {
      // A dull thump into packed straw and a dry rustle after it.
      low += 0.08 * (n - low)
      const thump = Math.sin(t * 2 * Math.PI * 85) * Math.exp(-t * 26)
      const rustle = (n - low) * 0.5 * Math.exp(-t * 14) * (0.6 + 0.4 * Math.sin(t * 380))
      data[i] = Math.min(1, t * 900) * (0.7 * thump + 0.5 * low * Math.exp(-t * 30) + rustle)
    } else if (kind === 'hit') {
      // A muffled blow on cloth and padding.
      low += 0.05 * (n - low)
      const thud = Math.sin(t * 2 * Math.PI * (70 - 30 * t)) * Math.exp(-t * 20)
      data[i] = Math.min(1, t * 700) * (0.8 * thud + 0.9 * low * Math.exp(-t * 24))
    } else {
      // Wood and iron: a sharp knock with a short ring.
      low += 0.3 * (n - low)
      const ring =
        Math.sin(t * 2 * Math.PI * 920) * Math.exp(-t * 32) +
        0.6 * Math.sin(t * 2 * Math.PI * 1490) * Math.exp(-t * 45) +
        0.5 * Math.sin(t * 2 * Math.PI * 210) * Math.exp(-t * 22)
      data[i] = Math.min(1, t * 2000) * (0.45 * ring + 0.6 * low * Math.exp(-t * 60))
    }
  }
  return data
}

export function combatSounds() {
  const enabled = document.querySelector<HTMLInputElement>('#sound')
  let audio: AudioContext | undefined
  const bank = new Map<string, AudioBuffer>()
  function unlock() {
    if (!enabled?.checked || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') void audio.resume().catch(() => {})
    } catch {
      audio = undefined
    }
  }
  window.addEventListener('keydown', unlock)
  window.addEventListener('pointerdown', unlock)
  enabled?.addEventListener('change', unlock)
  /** Plays `kind`; `strength` 0–1 sets its loudness. */
  return (kind: CombatSound, strength = 1) => {
    if (!enabled?.checked || audio?.state !== 'running') return
    const variant = Math.floor(Math.random() * 3)
    const key = kind + variant
    let sample = bank.get(key)
    if (!sample) {
      const wave = combatWave(kind, audio.sampleRate, variant)
      sample = audio.createBuffer(1, wave.length, audio.sampleRate)
      sample.getChannelData(0).set(wave)
      bank.set(key, sample)
    }
    const source = audio.createBufferSource(),
      gain = audio.createGain()
    source.buffer = sample
    source.playbackRate.value = 0.92 + Math.random() * 0.16
    const level = { swing: 0.16, straw: 0.42, hit: 0.4, block: 0.32 }[kind]
    gain.gain.value = level * Math.min(1, Math.max(0.2, strength))
    source.connect(gain).connect(audio.destination)
    source.start()
  }
}
