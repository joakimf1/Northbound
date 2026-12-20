import { test, expect, type Page } from '@playwright/test'

async function start(page: Page, hash: string) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 640, height: 400 })
  await page.addInitScript(() => {
    // This checks inputs, camera, arrow flight and inventory. Keep the scene
    // and rig updates but skip rasterization on the software GPU.
    const gl = WebGL2RenderingContext.prototype
    gl.drawArrays = gl.drawArraysInstanced = gl.drawElements = gl.drawElementsInstanced = () => {}
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  await page.goto('/#'+hash)
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await frames(2)
  return { frames, errors }
}

test('a fully drawn shot at the stag leads to meat and a hide', async ({ page }) => {
  const { frames, errors } = await start(page, 'hunt')
  await page.keyboard.press('2')
  await page.mouse.move(305, 180)
  await page.mouse.down({ button: 'right' })
  await frames(16)
  await page.keyboard.press('z')
  await frames(5)
  await expect(page.locator('#toast')).toContainText('Red deer down')
  await page.mouse.up({ button: 'right' })
  await page.keyboard.press('2')
  await page.keyboard.down('w')
  await frames(30)
  await page.keyboard.up('w')
  await expect(page.locator('#road-work')).toContainText('N · Dress red deer')
  await page.keyboard.press('n')
  await frames(2)
  await expect(page.locator('#toast')).toContainText('Venison ×3 and a hide')
  expect(errors).toEqual([])
})

test('the wolf pack drives an unguarded traveller back to Ravnhavn', async ({ page }) => {
  const { frames, errors } = await start(page, 'wolves')
  await expect(page.locator('#road-work')).toContainText('Grey wolf')
  await frames(56)
  await expect(page.locator('#toast')).toContainText('Hunters brought you back')
  await expect(page.locator('#road-work')).not.toContainText('Grey wolf')
  expect(errors).toEqual([])
})

test('N sets the snare at the marked post', async ({ page }) => {
  const { frames, errors } = await start(page, 'snare')
  await expect(page.locator('#road-work')).toContainText('Set hare snare')
  await page.keyboard.press('n')
  await frames(2)
  await expect(page.locator('#road-work')).toContainText('Snare set')
  expect(errors).toEqual([])
})

test('Ketil’s bull elk feeds east of the trail while his hunt is on', async ({ page }) => {
  const { frames, errors } = await start(page, 'elk')
  await frames(4)
  await expect(page.locator('#road-work')).toContainText('Bull elk tracks')
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toContainText('Ketil’s elk · A bull elk feeds east of the inland trail')
  expect(errors).toEqual([])
})
