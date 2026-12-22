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
  await expect(page.locator('#toast')).toContainText('Dressing red deer')
  await frames(49)
  await expect(page.locator('#toast')).toContainText('Venison ×3 and a hide · Stag antlers ×1')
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

test('Ketil’s bull elk feeds west of the trail while his hunt is on', async ({ page }) => {
  const { frames, errors } = await start(page, 'elk')
  await frames(4)
  await expect(page.locator('#road-work')).toContainText('Bull elk tracks')
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toContainText('Ketil’s elk · A bull elk feeds west of the inland trail')
  expect(errors).toEqual([])
})

test('the traveller reads a trail, rests, drinks and eats from the pack', async ({ page }) => {
  const { frames, errors } = await start(page, 'view-tracks')
  const motion = page.locator('#motion')
  await expect(page.locator('#road-work')).toContainText('N to inspect')
  await page.keyboard.press('n')
  await frames(7)
  await expect(motion).toContainText('Inspect tracks')
  await frames(19)
  await expect(page.locator('#toast')).toContainText('toward the west')
  await page.keyboard.press('6')
  await frames(8)
  await expect(motion).toContainText('Rest')
  await page.keyboard.press('6')
  await frames(6)
  await expect(motion).toContainText('Idle')
  await page.keyboard.press('Shift+7')
  await frames(9)
  await expect(motion).toContainText('Drink')
  await frames(16)
  await page.keyboard.press('i')
  await page.keyboard.press('b')
  await page.locator('.slot[title="Dried fish"]').click()
  await page.getByRole('button', { name: 'Eat', exact: true }).click()
  await frames(5)
  await expect(page.locator('#inventory')).toBeHidden()
  await expect(motion).toContainText('Eat')
  expect(errors).toEqual([])
})

test('the traveller sidesteps and rolls on the trail', async ({ page }) => {
  const { frames, errors } = await start(page, 'yard')
  const motion = page.locator('#motion')
  await page.keyboard.down('a')
  await page.keyboard.press('8')
  await frames(2)
  await page.keyboard.up('a')
  await expect(motion).toContainText('Sidestep')
  await frames(7)
  await page.keyboard.press('Shift+Digit8')
  await frames(3)
  await expect(motion).toContainText('Roll')
  await frames(9)
  await expect(motion).toContainText('Idle')
  expect(errors).toEqual([])
})

test('Brand can be shoved, disarmed and thrown for two touches', async ({ page }) => {
  const { frames, errors } = await start(page, 'yard')
  await page.keyboard.press('i')
  await page.keyboard.press('b')
  await page.locator('.slot[title="Sword"]').click()
  await page.getByRole('button', { name: 'Equip', exact: true }).click()
  await expect(page.locator('.worn')).toContainText('Sword')
  // Let the game consume the menu clicks while the inventory still owns input.
  await frames(2)
  await page.keyboard.press('i')
  await frames(3)
  await page.keyboard.press('x')
  await page.keyboard.down('b')
  await frames(10)
  await page.keyboard.up('b')
  await expect(page.locator('#bout')).toBeVisible()
  for (const [key, result] of [['0', 'Disarmed!'], ['Shift+Digit9', 'Takedown!']] as const) {
    await page.keyboard.press('9')
    await frames(5)
    await expect(page.locator('#toast')).toContainText('Off balance')
    await page.keyboard.press(key)
    await frames(12)
    await expect(page.locator('#toast')).toContainText(result)
    if (key === '0') await frames(31)
  }
  await expect(page.locator('#bout')).toContainText('●●○')
  await expect(page.getByRole('meter', { name: 'Brand' })).toHaveAttribute('aria-valuenow', '1')
  expect(errors).toEqual([])
})

test('a close sword hit updates the wounded wolf’s meter and shows damage', async ({ page }) => {
  const { frames, errors } = await start(page, 'wolves')
  await page.keyboard.press('i')
  await page.keyboard.press('b')
  await page.locator('.slot[title="Sword"]').first().click()
  await page.getByRole('button', { name: 'Equip', exact: true }).click()
  await frames(2)
  await page.keyboard.press('i')
  await page.keyboard.press('x')
  await frames(11)
  const wolves = page.getByRole('meter', { name: /Grey wolf/ })
  await expect(wolves).toHaveCount(2)
  await expect(wolves.first()).toHaveAttribute('aria-valuenow', '2')
  await page.keyboard.press('z')
  await frames(5)
  const struck = page.locator('.combat-meter:visible').filter({
    has: page.locator('[role=meter][aria-valuemax="2"][aria-valuenow="1"]'),
  })
  await expect(struck.locator('b')).toBeVisible()
  await expect(struck.locator('b')).toHaveText('−1')
  await expect(page.getByRole('meter', { name: 'You' })).toHaveAttribute('aria-valuenow', '3')
  expect(errors).toEqual([])
})
