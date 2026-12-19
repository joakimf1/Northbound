import { dock,road } from '../world/hrafnfjord.ts'
import { hall,hallBridge } from '../world/hall-layout.ts'
import { creek } from '../world/cove.ts'
import type { Pose } from './motor.ts'

export function footing(x: number, z: number, course: boolean, wet=0, snow=false) {
  if (Math.abs(x) <= 1.325 && z >= -6.08 && z <= 4.15) return 'wood'
  if (course) return Math.abs(x) > 1.4 && z < 16 ? 'stone' : 'wood'
  if([dock,hallBridge,hall].some(b=>Math.abs(x-b.x)<=b.w/2 && Math.abs(z-b.z)<=b.d/2))return 'wood'
  if(snow)return 'snow'
  if(z<1.7 || (z<354 && Math.abs(x-creek(z))<2.35) || (z>1186 && Math.abs(x-610)<8))return 'stone'
  if(wet>.21)return 'mud'
  if(road(x,z).distance<2.1)return 'gravel'
  return 'soil'
}

export function contact(previous: number, phase: number) {
  return (previous < 0.5 && phase >= 0.5) || phase < previous
}

// Synthesize the impact and the short scrape together. No sample downloads.
export function impact(
  kind: ReturnType<typeof footing>,
  rate: number,
  noise = Math.random,
) {
  const data = new Float32Array(Math.ceil(rate * 0.24))
  const wood = kind === 'wood',
    grit = kind === 'stone'
  let low = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const white = noise() * 2 - 1
    low += (white - low) * (grit ? 0.47 : 0.12)
    const thud =
      Math.sin(2 * Math.PI * t * (wood ? 132 : 83)) * Math.exp(-t * 26)
    const scrape = low * Math.exp(-Math.abs(t - 0.029) * 30)
    const tap =
      Math.sin(t * (wood ? 1870 : 4270)) * Math.exp(-t * (wood ? 34 : 100))
    if(kind==='snow'||kind==='gravel'||kind==='mud'){
      const crunch=kind==='snow'?.44:kind==='mud'?.16:.72
      const scuff=(white-low)*Math.exp(-Math.abs(t-.064)*24)*(.5+.5*Math.sin(t*173))
      const squelch=kind==='mud'?.22*Math.sin(t*2900/(1+t*7))*Math.exp(-Math.abs(t-.081)*38):0
      data[i]=Math.tanh(.32*thud+scrape+crunch*scuff+squelch)*Math.min(1,t*800)
      continue
    }
    data[i] =
      Math.min(1, t * 800) *
      (0.5 * thud + scrape + (kind === 'soil' ? 0 : 0.34 * tap))
  }
  return data
}

export function footsteps() {
  const enabled = document.querySelector<HTMLInputElement>('#sound')!
  let audio: AudioContext | undefined
  const bank = new Map<string, AudioBuffer>()
  function unlock() {
    if (!enabled.checked || !window.AudioContext) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') void audio.resume().catch(() => {})
    } catch {
      enabled.checked = false
    }
  }
  window.addEventListener('keydown', unlock)
  window.addEventListener('pointerdown', unlock)
  enabled.addEventListener('change', unlock)
  return (pose: Pose, course: boolean, landing: boolean,wet=0,snow=false) => {
    if (!enabled.checked || audio?.state !== 'running') return
    const kind = footing(pose.x, pose.z, course,wet,snow)
    const key = kind + Math.floor(Math.random() * 4)
    let sample = bank.get(key)
    if (!sample) {
      const wave = impact(kind, audio.sampleRate)
      sample = audio.createBuffer(1, wave.length, audio.sampleRate)
      sample.getChannelData(0).set(wave)
      bank.set(key, sample)
    }
    const source = audio.createBufferSource(),
      gain = audio.createGain()
    source.buffer = sample
    source.playbackRate.value = (landing ? 0.75 : 0.94) + Math.random() * 0.12
    gain.gain.value = landing ? 0.38 : 0.105 + 0.028 * pose.speed
    source.connect(gain).connect(audio.destination)
    source.start()
  }
}
