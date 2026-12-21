// Synthesized animal sounds: a sheep's bleat (deeper for ewes, higher for
// lambs), a hen's cluck and her startled cackle, a raven's caw, wing beats
// and a fish's splash. Like the footsteps and combat sounds they are made
// once from tones and noise, then replayed with a little variation; nothing
// is downloaded. Placed by distance and side. Off when Sound is off.

export type AnimalSound = 'bleat' | 'lamb' | 'cluck' | 'cackle' | 'caw' | 'wings' | 'splash'

function noise(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s / 2 ** 32) * 2 - 1
  }
}

const lengths: Record<AnimalSound, number> = {
  bleat: 0.85,
  lamb: 0.6,
  cluck: 0.32,
  cackle: 1.1,
  caw: 0.62,
  wings: 0.7,
  splash: 0.55,
}

/**
 * A voiced call: a buzzy source (a few harmonics with jitter) through two
 * resonances (formants), shaped by an envelope.
 */
function voice(
  data: Float32Array,
  rate: number,
  from: number,
  to: number,
  pitch: (t: number) => number,
  formants: readonly [number, number, number][],
  envelope: (t: number) => number,
  rough: number,
  random: () => number,
) {
  let phase = 0
  const state = formants.map(() => ({ y1: 0, y2: 0 }))
  for (let i = Math.floor(from * rate); i < Math.min(data.length, to * rate); i++) {
    const t = i / rate - from
    phase += (pitch(t) * (1 + rough * random() * 0.02)) / rate
    // A pulse train rich in harmonics, with a little breath.
    const p = phase % 1
    let x = (p < 0.18 ? Math.sin((p / 0.18) * Math.PI) : 0) + random() * 0.08 * rough
    let y = 0
    formants.forEach(([freq, width, gain], k) => {
      const r = Math.exp((-Math.PI * width) / rate)
      const c = 2 * r * Math.cos((2 * Math.PI * freq) / rate)
      const s = state[k]!
      const out = x * (1 - r) + c * s.y1 - r * r * s.y2
      s.y2 = s.y1
      s.y1 = out
      y += out * gain
    })
    x = y
    data[i] = (data[i] ?? 0) + x * envelope(t)
  }
}

/** The samples for one sound at `rate` samples per second. */
export function animalWave(kind: AnimalSound, rate: number, variant = 0) {
  const data = new Float32Array(Math.ceil(lengths[kind] * rate))
  const random = noise(41 + variant * 97 + kind.length * 13)
  const pulse = (t: number, len: number) =>
    Math.min(1, t / 0.03) * Math.max(0, 1 - t / len) ** 0.6
  if (kind === 'bleat' || kind === 'lamb') {
    // "Määä": a rising onset, a wobble in the middle, a falling tail.
    const base = (kind === 'lamb' ? 410 : 190) * (1 + variant * 0.06)
    const len = lengths[kind] - 0.05
    voice(
      data,
      rate,
      0,
      len,
      (t) => base * (1 + 0.12 * Math.min(1, t * 8) - 0.1 * (t / len)) * (1 + 0.06 * Math.sin(t * 2 * Math.PI * 7.5)),
      kind === 'lamb'
        ? [[900, 160, 1.4], [2300, 260, 0.6]]
        : [[620, 120, 1.6], [1700, 220, 0.7], [2600, 300, 0.25]],
      (t) => Math.min(1, t / 0.06) * Math.max(0, 1 - ((t - len * 0.55) / (len * 0.45)) ** 2) * (t < len * 0.55 ? 1 : 1),
      1.6,
      random,
    )
  } else if (kind === 'cluck' || kind === 'cackle') {
    // Short throaty knocks; a cackle is a run of them rising to a squawk.
    const knocks = kind === 'cluck' ? [0, 0.14] : [0, 0.09, 0.18, 0.27, 0.36, 0.52]
    knocks.forEach((at, k) => {
      const len = kind === 'cackle' && k === knocks.length - 1 ? 0.45 : 0.07
      const base = (kind === 'cackle' ? 340 + k * 40 : 300) * (1 + variant * 0.05)
      voice(
        data,
        rate,
        at,
        at + len,
        (t) => base * (1 + (len > 0.1 ? 0.5 * Math.sin(Math.min(1, t / len) * Math.PI) : 0.15 * (1 - t / len))),
        [[1100, 300, 1.3], [2700, 500, 0.5]],
        (t) => pulse(t, len),
        2.4,
        random,
      )
    })
  } else if (kind === 'caw') {
    // A harsh, nasal "kraa" dropping a little in pitch.
    const len = lengths.caw - 0.06
    voice(
      data,
      rate,
      0,
      len,
      (t) => 420 * (1 + variant * 0.07) * (1.05 - 0.2 * (t / len)),
      [[1250, 260, 1.4], [2400, 380, 0.9], [3500, 500, 0.35]],
      (t) => Math.min(1, t / 0.02) * Math.max(0, 1 - t / len) ** 0.4,
      5,
      random,
    )
  } else if (kind === 'wings') {
    // Four or five heavy beats of air.
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      low += 0.12 * (random() - low)
      const beat = Math.max(0, Math.sin(t * 2 * Math.PI * 6.8)) ** 3
      data[i] = low * 2.8 * beat * Math.max(0, 1 - t / lengths.wings)
    }
  } else {
    // A plop: a short falling tone and a hiss of spray.
    let low = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      low += 0.3 * (random() - low)
      const tone = Math.sin(2 * Math.PI * (520 - 1800 * Math.min(t, 0.08)) * t) * Math.exp(-t * 38)
      const spray = (random() - low) * 0.5 * Math.exp(-t * 9)
      data[i] = Math.min(1, t * 600) * (0.8 * tone + 0.6 * low * Math.exp(-t * 16) + spray)
    }
  }
  // Normalize so every sound peaks at the same level before its gain.
  let peak = 0
  for (const v of data) peak = Math.max(peak, Math.abs(v))
  if (peak > 0) for (let i = 0; i < data.length; i++) data[i] = data[i]! / peak
  return data
}

const levels: Record<AnimalSound, number> = {
  bleat: 0.22,
  lamb: 0.18,
  cluck: 0.14,
  cackle: 0.2,
  caw: 0.24,
  wings: 0.2,
  splash: 0.2,
}

export function animalSounds() {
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
  /**
   * Plays `kind` at `distance` metres, `side` −1 (left) … 1 (right) of the
   * listener; quiet beyond about 40 m.
   */
  return (kind: AnimalSound, distance: number, side = 0, strength = 1) => {
    if (!enabled?.checked || audio?.state !== 'running') return
    const fall = 1 / (1 + (distance / 6) ** 1.6)
    // Written so that a distance that is no number is silent too.
    if (!(fall >= 0.03) || !Number.isFinite(side)) return
    const variant = Math.floor(Math.random() * 3)
    const key = kind + variant
    let sample = bank.get(key)
    if (!sample) {
      const wave = animalWave(kind, audio.sampleRate, variant)
      sample = audio.createBuffer(1, wave.length, audio.sampleRate)
      sample.getChannelData(0).set(wave)
      bank.set(key, sample)
    }
    const source = audio.createBufferSource(),
      gain = audio.createGain()
    source.buffer = sample
    source.playbackRate.value = 0.94 + Math.random() * 0.12
    gain.gain.value = levels[kind] * fall * Math.min(1, Math.max(0.2, strength))
    let out: AudioNode = source.connect(gain)
    if (audio.createStereoPanner) {
      const pan = audio.createStereoPanner()
      pan.pan.value = Math.max(-1, Math.min(1, side)) * 0.8
      out = out.connect(pan)
    }
    out.connect(audio.destination)
    source.start()
  }
}
