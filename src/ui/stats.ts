import type { WebGLRenderer } from 'three'

export function createStats(renderer: WebGLRenderer) {
  const output = document.querySelector('output')!
  const button = document.querySelector('#stats')!
  function toggle() {
    output.hidden = !output.hidden
    button.setAttribute('aria-pressed', String(!output.hidden))
  }
  button.addEventListener('click', toggle)
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'F3') return
    event.preventDefault()
    if (!event.repeat) toggle()
  })
  let frames = 0
  let elapsed = 0
  return (dt: number) => {
    frames++
    elapsed += dt
    if (elapsed < 0.5) return
    const { render, memory } = renderer.info
    output.value = [
      Math.round(frames / elapsed) +
        ' fps · ' +
        ((1000 * elapsed) / frames).toFixed(1) +
        ' ms',
      render.calls + ' draws · ' + render.triangles + ' triangles',
      memory.geometries + ' geometries · ' + memory.textures + ' textures',
    ].join('\n')
    frames = elapsed = 0
  }
}
