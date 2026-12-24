// The sounds of places: the falls' roar, the hearth and the talk in the
// longhouse, the smith's hammer, gulls and creaking timber at the pier, and
// wind over high ground. Beds are looped noise through filters; one-shots
// (sparks, gulls, creaks, hammer blows) are made once from tones and noise
// and replayed with variation. Levels come from soundscape.ts. Nothing is
// downloaded. Follows "Nature and weather"; the wind, rain, shore and creek
// beds are in storm-sound.ts.
import { placeWave, soundscape, sources, type Mix, type PlaceSound } from './soundscape.ts'

export interface Ears {
  x: number
  /** Ground height under the listener. */
  y: number
  z: number
  /** The camera's yaw (0 = looking along -z), for left and right. */
  yaw: number
}

const level = {
  falls: 0.11,
  rumble: 0.02,
  murmur: 0.09,
  whistle: 0.05,
  pop: 0.13,
  gull: 0.15,
  creak: 0.09,
  clink: 0.24,
  thud: 0.2,
}

export function placesSound() {
  const enabled = document.querySelector<HTMLInputElement>('#ambience')!
  let ctx: AudioContext | undefined
  let beds: ReturnType<typeof build> | undefined
  const bank = new Map<string, AudioBuffer>()

  function build(audio: AudioContext) {
    const noise = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const source = () => {
      const s = audio.createBufferSource()
      s.buffer = noise
      s.loop = true
      s.start(0, Math.random() * 5)
      return s
    }
    const filter = (type: BiquadFilterType, hz: number, q = 0.7) => {
      const f = audio.createBiquadFilter()
      f.type = type
      f.frequency.value = hz
      f.Q.value = q
      return f
    }
    const gain = (value = 0) => {
      const g = audio.createGain()
      g.gain.value = value
      return g
    }
    /** A slow oscillator that moves `param` by ±depth. */
    const wobble = (hz: number, depth: number, param: AudioParam) => {
      const o = audio.createOscillator()
      o.frequency.value = hz
      const g = gain(depth)
      o.connect(g).connect(param)
      o.start()
    }
    const pan = (value = 0) => {
      const p = audio.createStereoPanner()
      p.pan.value = value
      return p
    }

    // The falls: a body of rushing water, a low rumble and a hiss of spray.
    const falls = gain(),
      fallsPan = pan()
    for (const [type, hz, share] of [
      ['lowpass', 1300, 1],
      ['bandpass', 240, 0.9],
      ['highpass', 3400, 0.22],
    ] as const) {
      const part = gain(share)
      source().connect(filter(type, hz, type === 'bandpass' ? 0.9 : 0.6)).connect(part).connect(falls)
      wobble(0.13 + Math.random() * 0.1, share * 0.16, part.gain)
    }
    falls.connect(fallsPan).connect(audio.destination)

    // The fire's low breath under the pops.
    // (The flutter sits on its own gain so the bed can be turned fully off.)
    const rumble = gain()
    const flutter = gain(0.7)
    source().connect(filter('lowpass', 150)).connect(flutter).connect(rumble).connect(audio.destination)
    wobble(0.31, 0.3, flutter.gain)

    // Talk: four voices, each noise through two vowel-like resonances and
    // switched on and off at a syllable rate no two share.
    const murmur = gain(),
      murmurPan = pan()
    for (const [centre, rate] of [
      [430, 2.3],
      [520, 3.1],
      [610, 4.3],
      [700, 5.7],
    ] as const) {
      const voice = gain(0.5)
      const src = source()
      src.connect(filter('bandpass', centre, 3.5)).connect(voice)
      src.connect(filter('bandpass', centre * 2.7, 4)).connect(gain(0.45)).connect(voice)
      wobble(rate, 0.45, voice.gain)
      voice.connect(murmur)
    }
    murmur.connect(filter('lowpass', 3200)).connect(murmurPan).connect(audio.destination)

    // Wind over high ground: a thin whistle that wanders.
    const whistle = gain()
    const tone = filter('bandpass', 700, 7)
    source().connect(tone).connect(whistle).connect(audio.destination)
    wobble(0.11, 260, tone.frequency)
    wobble(0.37, 90, tone.frequency)

    return { falls, fallsPan, rumble, murmur, murmurPan, whistle }
  }

  function start() {
    if (!enabled.checked || !window.AudioContext) return
    if (ctx) {
      void ctx.resume().catch(() => {})
      return
    }
    try {
      ctx = new AudioContext()
      beds = build(ctx)
    } catch {
      ctx = undefined
      beds = undefined
    }
  }
  enabled.addEventListener('change', () => {
    if (enabled.checked) start()
    else if (ctx) void ctx.suspend()
  })
  window.addEventListener('pointerdown', start)
  window.addEventListener('keydown', start)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend()
    else if (enabled.checked) void ctx?.resume()
  })

  const side = (ears: Ears, x: number, z: number) => {
    const dx = x - ears.x,
      dz = z - ears.z
    // The camera looks along (-sin yaw, -cos yaw); its right is (cos, -sin).
    return Math.max(-1, Math.min(1, (dx * Math.cos(ears.yaw) - dz * Math.sin(ears.yaw)) / (Math.hypot(dx, dz) || 1)))
  }

  function shot(kind: PlaceSound, volume: number, panning: number, rate = 1) {
    const audio = ctx
    if (!audio || volume < 0.004) return
    const variant = Math.floor(Math.random() * 3)
    const key = kind + variant
    let buffer = bank.get(key)
    if (!buffer) {
      const wave = placeWave(kind, audio.sampleRate, variant)
      buffer = audio.createBuffer(1, wave.length, audio.sampleRate)
      buffer.getChannelData(0).set(wave)
      bank.set(key, buffer)
    }
    const src = audio.createBufferSource(),
      g = audio.createGain(),
      p = audio.createStereoPanner()
    src.buffer = buffer
    src.playbackRate.value = rate * (0.95 + Math.random() * 0.1)
    g.gain.value = volume
    p.pan.value = panning
    src.connect(g).connect(p).connect(audio.destination)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
      p.disconnect()
    }
    src.start()
  }

  // Timers, in seconds of play, for the sounds that come and go.
  let pop = 0,
    gull = 6,
    creak = 4,
    forge = 3
  let song=1, rustle=0
  let blows = 0
  let gulls = 0

  /** `away`: the sounds of another land, and where they come from there. */
  return (ears: Ears, hour: number, wind: number, dt: number, fair = false, away?: { mix: Mix; from: Record<keyof typeof sources, { x: number; z: number }> }) => {
    if (!ctx || !beds || ctx.state !== 'running' || !enabled.checked) return
    const mix = away?.mix ?? soundscape(ears.x, ears.y, ears.z, hour, fair), from = away?.from ?? sources
    const t = ctx.currentTime
    const ease = (param: AudioParam, value: number, seconds = 0.4) => param.setTargetAtTime(value, t, seconds)
    ease(beds.falls.gain, level.falls * mix.falls)
    beds.fallsPan.pan.setTargetAtTime(side(ears, from.falls.x, from.falls.z) * 0.7, t, 0.3)
    ease(beds.rumble.gain, level.rumble * mix.fire)
    ease(beds.murmur.gain, level.murmur * mix.murmur)
    // Heard through the walls from one side; all around once inside.
    beds.murmurPan.pan.setTargetAtTime(
      side(ears, from.hearth.x, from.hearth.z) * (1 - mix.inside) * 0.6,
      t,
      0.5,
    )
    const gale = Math.min(1, Math.max(0, (wind - 0.6) / 1.8))
    ease(beds.whistle.gain, level.whistle * mix.heights * (0.3 + 0.7 * gale), 0.8)

    // Leaves rustle after dark too. Songbirds fall quiet as a gale builds.
    if(mix.forest>.04){
      if((rustle-=dt)<0){
        shot('leaves',mix.forest*(.042+.044*gale),Math.random()-.5)
        rustle=1.8+Math.random()*3
      }
      if(hour>5 && hour<20 && (song-=dt)<0){
        shot('warbler',.064*mix.forest*(1-gale),Math.random()*1.8-.9)
        song=(hour<9?4:9)+Math.random()*12
      }
    }
    // Sparks and pops from the hearth, more often the nearer the fire.
    if (mix.fire > 0.04) {
      pop -= dt
      while (pop < 0) {
        const near = Math.min(1, mix.fire)
        shot('pop', level.pop * (0.4 + 0.6 * Math.random()) * near ** 0.8, (Math.random() - 0.5) * 0.4 * (1 - mix.inside))
        pop += (0.12 + 0.55 * Math.random()) / (0.35 + near)
      }
    } else pop = 0.2

    // The smith: a run of blows, then a pause while the iron is turned.
    if (mix.forge > 0.03) {
      forge -= dt
      if (forge < 0) {
        const smith=ears.z>600?from.furnace:from.forge
        const where = side(ears, smith.x, smith.z) * 0.8
        // Hammer on the hot iron is dull; the blows that ring land on the anvil.
        const ring = blows % 2 === 1 || blows === 0
        shot(ring ? 'clink' : 'thud', (ring ? level.clink : level.thud) * mix.forge ** 1.1, where, ring ? 1 : 0.95)
        blows++
        if (blows >= 3 + (Math.floor(Math.random() * 3) | 0)) {
          blows = 0
          forge = 3 + Math.random() * 4
        } else forge = 0.42 + Math.random() * 0.14
      }
    } else {
      forge = 2
      blows = 0
    }

    // Gulls in a little cluster, then a long quiet.
    if (mix.gulls > 0.04) {
      gull -= dt
      if (gull < 0) {
        shot('gull', level.gull * mix.gulls ** 0.7, (Math.random() - 0.5) * 1.5, 0.92 + Math.random() * 0.2)
        gulls++
        if (gulls >= 1 + Math.floor(Math.random() * 3)) {
          gulls = 0
          gull = 9 + Math.random() * 16
        } else gull = 0.5 + Math.random() * 1.1
      }
    } else gull = Math.min(gull, 8)

    // Timber and rope working at the moorings.
    if (mix.harbour > 0.05) {
      creak -= dt
      if (creak < 0) {
        const dock=ears.x>600?from.quay:from.harbour
        shot('creak', level.creak * mix.harbour, side(ears, dock.x, dock.z) * 0.7)
        creak = 5 + Math.random() * 8
      }
    } else creak = Math.min(creak, 4)
  }
}
