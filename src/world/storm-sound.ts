export function stormSound() {
  const enabled = document.querySelector<HTMLInputElement>('#ambience')!
  let ctx: AudioContext | undefined
  const gains: GainNode[] = []
  function start() {
    if (!enabled.checked || !window.AudioContext) return
    if (ctx) {
      void ctx.resume().catch(() => {})
      return
    }
    try {
      ctx = new AudioContext()
      const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      for (const [hz, type] of [
        [410, 'lowpass'],
        [5200, 'lowpass'],
        [94, 'lowpass'],
        [660, 'lowpass'],
        [1760, 'bandpass'],
      ] as const) {
        const src = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter(),
          gain = ctx.createGain()
        src.buffer = noise
        src.loop = true
        filter.type = type
        filter.frequency.value = hz
        gain.gain.value = 0
        src.connect(filter).connect(gain).connect(ctx.destination)
        src.start(0, Math.random() * 3)
        gains.push(gain)
      }
    } catch {
      enabled.checked = false
    }
  }
  enabled.onchange = () => {
    if (enabled.checked) start()
    else if (ctx) void ctx.suspend()
  }
  window.addEventListener('pointerdown', start)
  window.addEventListener('keydown', start)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx?.suspend()
    else if (enabled.checked) void ctx?.resume()
  })
  let nextCall = 0
  return (
    wind: number,
    rain: number,
    thunder: boolean,
    {
      night,
      life,
      shore,
      stream,
    }: { night: number; life: number; shore: number; stream: number },
  ) => {
    if (!ctx || ctx.state !== 'running' || !enabled.checked || gains.length < 5)
      return
    const t = ctx.currentTime
    gains[0]!.gain.setTargetAtTime(wind * 0.16, t, 0.24)
    gains[1]!.gain.setTargetAtTime(rain * 0.095, t, 0.15)
    gains[3]!.gain.setTargetAtTime(
      shore * (0.026 + 0.02 * Math.sin(t * 1.11) ** 2) * (1 - rain * 0.5),
      t,
      0.45,
    )
    gains[4]!.gain.setTargetAtTime(stream * 0.048, t, 0.3)
    if ((night > 0.38 || life > 0.34) && t >= nextCall) {
      const dark = night > 0.38
      const coast = shore > 0.6
      const volume = dark ? night : life
      nextCall = t + (dark ? 13 : 6) + Math.random() * 10
      const phrase = dark
        ? [
            [0, 396, 317, 0.57],
            [0.74, 368, 287, 0.57],
          ]
        : coast
          ? [
              [0, 1410, 1110, 0.25],
              [0.29, 1220, 830, 0.31],
            ]
          : [
              [0, 2110, 2870, 0.09],
              [0.14, 2500, 1870, 0.11],
              [0.31, 1980, 2390, 0.1],
            ]
      const pan = ctx.createStereoPanner()
      pan.pan.value = (Math.random() - 0.5) * 1.3
      pan.connect(ctx.destination)
      let remaining = phrase.length
      for (const [delay, first, last, duration] of phrase as [
        number,
        number,
        number,
        number,
      ][]) {
        const note = ctx.createOscillator()
        const envelope = ctx.createGain()
        const at = t + delay
        note.type = coast && !dark ? 'triangle' : 'sine'
        note.frequency.setValueAtTime(first, at)
        note.frequency.exponentialRampToValueAtTime(last, at + duration * 0.86)
        envelope.gain.setValueAtTime(0.0001, at)
        envelope.gain.exponentialRampToValueAtTime(
          (dark ? 0.019 : 0.013) * volume,
          at + duration * 0.17,
        )
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
        note.connect(envelope).connect(pan)
        note.start(at)
        note.stop(at + duration)
        note.onended = () => {
          note.disconnect()
          envelope.disconnect()
          if (--remaining === 0) pan.disconnect()
        }
      }
    }
    if (thunder) {
      const g = gains[2]!.gain
      g.setValueAtTime(0, t + 0.8)
      g.linearRampToValueAtTime(1.4, t + 0.93)
      g.exponentialRampToValueAtTime(0.001, t + 4.6)
    }
  }
}
