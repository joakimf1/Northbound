import { Vector3, type Camera } from 'three'
import type { Strike } from '../character/strike.ts'
import type { Target } from '../combat/arms.ts'
import './combat-health.css'

function meter(parent: HTMLElement, id: string) {
  const box = document.createElement('div')
  box.className = 'combat-meter'
  box.dataset.actor = id
  const label = document.createElement('span')
  const bar = document.createElement('div')
  bar.className = 'health-track'
  bar.setAttribute('role', 'meter')
  bar.setAttribute('aria-valuemin', '0')
  const lag = document.createElement('i'),
    fill = document.createElement('i')
  bar.append(lag, fill)
  const flash = document.createElement('b')
  box.append(label, bar, flash)
  parent.append(box)
  let previous: number | undefined,
    decay = 0,
    from = 0
  return {
    box,
    reset() {
      box.hidden = true
      previous = undefined
      decay = 0
    },
    get showing() {
      return previous !== undefined
    },
    update(name: string, hp: number, max: number, warn: boolean, dt: number) {
      if (previous !== undefined && previous > hp) {
        decay = 0.64
        from = previous
        flash.textContent = '−' + (previous - hp)
      }
      if (previous === undefined || previous < hp) decay = 0
      previous = hp
      const title = warn ? name + '  ·  !' : name
      if (label.textContent !== title) label.textContent = title
      box.classList.toggle('threat', warn)
      box.classList.toggle('hit', decay > 0.45)
      bar.setAttribute('aria-label', name)
      bar.setAttribute('aria-valuemax', String(max))
      bar.style.setProperty('--parts', String(max))
      bar.setAttribute('aria-valuenow', String(hp))
      fill.style.width = (100 * hp) / max + '%'
      const t = Math.min(1, decay / 0.4)
      lag.style.width = (100 * (hp + (from - hp) * t)) / max + '%'
      flash.hidden = !decay
      flash.style.opacity = String(t)
      flash.style.transform = 'translateY(' + Math.round(-18 * (1 - decay / 0.64)) + 'px)'
      decay = Math.max(0, decay - dt)
      return decay > 0
    },
  }
}

/** Seconds the strokes of a string stay up after the last one. */
const lingers = 0.95

// The strokes played in a row, so that a string can be learnt and repeated.
function strokes(parent: HTMLElement) {
  const line = document.createElement('p')
  line.className = 'stroke-string'
  line.hidden = true
  parent.append(line)
  let seen = 0,
    left = 0
  return (strike: Strike, visible: boolean, dt: number) => {
    if (strike.count !== seen) {
      seen = strike.count
      if (!strike.chain) line.replaceChildren()
      while (line.children.length > 4) line.firstChild!.remove()
      const name = document.createElement('span')
      name.textContent = strike.form.name
      name.classList.toggle('mighty', strike.mighty)
      line.append(name)
      left = lingers
    }
    left = strike.playing ? lingers : Math.max(0, left - dt)
    line.hidden = !visible || !left || !line.children.length
    line.style.opacity = String(Math.min(1, left / 0.35))
  }
}

// Read actual wound counts, including arrow hits, throws and parries. Keep
// a defeated enemy visible just long enough to see the last damage segment.
export function combatHealth(camera: Camera, targets: Target[]) {
  const hud = document.createElement('div')
  hud.id = 'combat-health'
  document.body.append(hud)
  const self = meter(hud, 'player')
  const string = strokes(hud)
  const meters = new Map<Target, ReturnType<typeof meter>>()
  const point = new Vector3()
  return (dt: number, at: { x: number; z: number }, visible: boolean, strike: Strike) => {
    string(strike, visible, dt)
    let nearest = Infinity,
      player = 3
    const placed: { x: number; y: number }[] = []
    if (visible) camera.updateMatrixWorld()
    for (const foe of targets) {
      if (!foe.health) continue
      let row = meters.get(foe)
      const c = foe.capsule
      const d = Math.hypot(c.x - at.x, c.z - at.z)
      if (!visible || d > 17) {
        row?.reset()
        continue
      }
      const stats = foe.health()
      const live = stats.engaged && stats.hp > 0
      if (!live && !(row?.showing && stats.hp === 0)) {
        row?.reset()
        continue
      }
      if (live && d < nearest) {
        nearest = d
        player = stats.player
      }
      if (!row) {
        row = meter(hud, foe.id)
        meters.set(foe, row)
      }
      const damage = row.update(stats.name, stats.hp, stats.max, stats.warning, dt)
      if (!live && !damage) {
        row.reset()
        continue
      }
      point.set(c.x, c.y1 + c.radius + 0.26, c.z).applyMatrix4(camera.matrixWorldInverse)
      const side = Math.sign(point.x) || 1
      point.applyMatrix4(camera.projectionMatrix)
      const unseen =
        point.z > 1 || point.z < -1 || Math.abs(point.x) > 1 || Math.abs(point.y) > 1.2
      // One who strikes from outside the picture is told of at its edge, on
      // the side he comes from.
      row.box.hidden = unseen && !(live && stats.warning)
      row.box.dataset.side = unseen ? (side < 0 ? 'left' : 'right') : ''
      if (row.box.hidden) continue
      const x = unseen
        ? side < 0 ? 84 : innerWidth - 84
        : Math.round(Math.min(innerWidth - 62, Math.max(62, ((1 + point.x) * innerWidth) / 2)))
      let y = unseen ? Math.round(innerHeight * 0.46) : Math.round(Math.max(90, ((1 - point.y) * innerHeight) / 2))
      while (placed.some((p) => Math.abs(p.x - x) < 118 && Math.abs(p.y - y) < 38)) y -= 39
      placed.push({ x, y })
      row.box.style.left = x + 'px'
      row.box.style.top = y + 'px'
    }
    if (nearest < Infinity) {
      self.box.hidden = false
      self.update('You', player, 3, false, dt)
    } else self.reset()
  }
}
