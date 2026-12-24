// The room the music sounds in: what a wooden hall sends back of a clap, as
// samples for a ConvolverNode. A few first reflections and then a tail whose
// high notes die away sooner than its low ones. Pure.

const seconds = 2.4

/** The room's answer for the left and right ear at `rate` samples a second. */
export function room(rate: number, random: () => number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const ear = (side: number) => {
    const data = new Float32Array(Math.ceil(seconds * rate))
    /** What is left of a sound after `t` seconds in a room that takes `long` to be silent (60 dB). */
    const left = (t: number, long: number) => Math.exp((-6.9 * t) / long)
    const soft = 1 - Math.exp((-2 * Math.PI * 420) / rate), bright = 1 - Math.exp((-2 * Math.PI * 3200) / rate)
    let low = 0, mid = 0, floor = 0
    const deep = 1 - Math.exp((-2 * Math.PI * 130) / rate)
    for (let i = 0; i < data.length; i++) {
      const t = i / rate - 0.022, noise = random() * 2 - 1
      low += soft * (noise - low)
      mid += bright * (noise - mid)
      if (t < 0) continue
      const value = 2.4 * low * left(t, 2.3) + (mid - low) * left(t, 1.8) + 0.55 * (noise - mid) * left(t, 0.8)
      // Nothing below the voices: it would only be mud.
      floor += deep * (value - floor)
      data[i] = (value - floor) * Math.min(1, 0.25 + t / 0.06)
    }
    for (const [n, ms] of [19, 27, 38, 47, 61, 73].entries())
      data[Math.floor(((ms + side * 3.1 + n * side * 0.7) / 1000) * rate)]! += (n % 2 ? -1 : 1) * 2.2 * 0.8 ** n
    let sum = 0
    for (const v of data) sum += v * v
    const scale = 1 / Math.sqrt(sum)
    for (let i = 0; i < data.length; i++) data[i]! *= scale
    return data
  }
  return [ear(0), ear(1)]
}
