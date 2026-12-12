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
      for (const hz of [410, 5200, 94]) {
        const src = ctx.createBufferSource(),
          filter = ctx.createBiquadFilter(),
          gain = ctx.createGain()
        src.buffer = noise
        src.loop = true
        filter.type = 'lowpass'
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
  return (wind: number, rain: number, thunder: boolean, night: number) => {
    if (!ctx || !enabled.checked || gains.length < 3) return
    const t = ctx.currentTime
    gains[0]!.gain.setTargetAtTime(wind * 0.16, t, 0.24)
    gains[1]!.gain.setTargetAtTime(rain * 0.095, t, 0.15)
    if (night > 0.38 && t > nextCall) {
      // Distant paired owl calls with a gently falling pitch.
      nextCall = t + 12 + Math.random() * 14
      for (const delay of [0, 0.74]) {
        const note = ctx.createOscillator(),
          envelope = ctx.createGain()
        const at = t + delay
        note.frequency.setValueAtTime(396 - delay * 38, at)
        note.frequency.exponentialRampToValueAtTime(317 - delay * 41, at + 0.43)
        envelope.gain.setValueAtTime(0, at)
        envelope.gain.linearRampToValueAtTime(0.021 * night, at + 0.08)
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.57)
        note.connect(envelope).connect(ctx.destination)
        note.start(at)
        note.stop(at + 0.6)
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
