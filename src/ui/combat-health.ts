import { Vector3, type Camera } from 'three'
import type { Strike } from '../character/strike.ts'
import type { Target } from '../combat/arms.ts'
import { hud } from './hud.ts'
import './combat-health.css'

/** Seconds a foe's name stands over his bar; then the bar is enough. */
const named = 4

function meter(parent: HTMLElement, id: string) {
  const box = document.createElement('div')
  box.className = 'combat-meter'
  box.dataset.actor = id
  box.hidden = true
  const label = document.createElement('span')
  const bar = document.createElement('div')
  bar.className = 'health-track'
  bar.setAttribute('role', 'meter')
  bar.setAttribute('aria-valuemin', '0')
  const lag = document.createElement('i'),
    fill = document.createElement('i')
  bar.append(lag, fill)
  box.append(label, bar)
  parent.append(box)
  let previous: number | undefined,
    decay = 0,
    from = 0,
    age = 0
  return {
    box,
    reset() {
      box.hidden = true
      previous = undefined
      decay = age = 0
    },
    get showing() {
      return previous !== undefined
    },
    update(name: string, hp: number, max: number, warn: boolean, dt: number) {
      if (previous !== undefined && previous > hp) {
        decay = 0.64
        from = previous
      }
      if (previous === undefined || previous < hp) decay = 0
      previous = hp
      age += dt
      // A blow on its way takes the place of the name.
      const title = warn ? '!' : name
      if (label.textContent !== title) label.textContent = title
      box.classList.toggle('threat', warn)
      box.classList.toggle('known', age > named)
      box.classList.toggle('hit', decay > 0.45)
      bar.setAttribute('aria-label', name || 'You')
      bar.setAttribute('aria-valuemax', String(max))
      bar.style.setProperty('--parts', String(max))
      bar.setAttribute('aria-valuenow', String(hp))
      fill.style.width = (100 * hp) / max + '%'
      const t = Math.min(1, decay / 0.4)
      lag.style.width = (100 * (hp + (from - hp) * t)) / max + '%'
      decay = Math.max(0, decay - dt)
      return decay > 0
    },
  }
}

/** Seconds the strokes of a string stay up after the last one. */
const lingers = 0.95

// The strokes played in a row: a mark for each, and the name of the one that
// ends a string, so that it can be learnt and repeated.
function strokes(parent: HTMLElement) {
  const line = document.createElement('div')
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
      const mark = document.createElement('i')
      mark.title = strike.form.name
      if (strike.mighty) {
        mark.className = 'mighty'
        mark.textContent = strike.form.name
      }
      line.append(mark)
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
  const layer = document.createElement('div')
  layer.id = 'combat-health'
  document.body.append(layer)
  const string = strokes(hud('foot'))
  const self = meter(hud('foot'), 'player')
  self.reset()
  const meters = new Map<Target, ReturnType<typeof meter>>()
  const tips = hud('side')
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
        row = meter(layer, foe.id)
        meters.set(foe, row)
      }
      const damage = row.update(stats.name, stats.hp, stats.max, stats.warning, dt)
      if (!live && !damage) {
        row.reset()
        continue
      }
      point.set(c.x, c.y1 + c.radius + 0.14, c.z).applyMatrix4(camera.matrixWorldInverse)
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
        ? side < 0 ? 54 : innerWidth - 54
        : Math.round(Math.min(innerWidth - 42, Math.max(42, ((1 + point.x) * innerWidth) / 2)))
      let y = unseen ? Math.round(innerHeight * 0.46) : Math.round(Math.max(64, ((1 - point.y) * innerHeight) / 2))
      while (placed.some((p) => Math.abs(p.x - x) < 80 && Math.abs(p.y - y) < 22)) y -= 23
      // On a small screen a head can come behind the words of a tip.
      const words = tips.getBoundingClientRect()
      if (words.height && x - 46 < words.right && y > words.top - 6 && y < words.bottom + 24) y = Math.round(words.bottom + 26)
      placed.push({ x, y })
      row.box.style.left = x + 'px'
      row.box.style.top = y + 'px'
    }
    if (nearest < Infinity) {
      self.update('', player, 3, false, dt)
      self.box.hidden = false
    } else self.reset()
  }
}
