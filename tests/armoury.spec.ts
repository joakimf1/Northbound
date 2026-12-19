import { test, expect } from '@playwright/test'

test('armoury equips both hands, bashes and releases a throwing spear', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 980, height: 620 })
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
  await page.goto('/#armoury')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await frames(2)
  async function equip(name: string) {
    await page.locator('.slot[title="'+name+'"]').click()
    await page.getByRole('button',{ name:'Equip', exact:true }).click()
    await expect(page.locator('.worn')).toContainText(name)
  }
  await page.keyboard.press('i')
  await equip('Round shield')
  await equip('Dane axe')
  await expect(page.locator('.worn')).not.toContainText('Round shield')
  await page.keyboard.press('i')
  await page.keyboard.press('3')
  await frames(25)
  await page.keyboard.press('i')
  await equip('Bearded axe')
  await equip('Round shield')
  await page.keyboard.press('i')
  await page.keyboard.down('b')
  await frames(6)
  await page.keyboard.press('z')
  await frames(12)
  await page.keyboard.up('b')
  await page.keyboard.press('i')
  await equip('Throwing spear')
  await page.keyboard.press('i')
  await page.keyboard.press('4')
  await frames(14)
  await page.keyboard.press('i')
  await expect(page.locator('.worn')).not.toContainText('Throwing spear')
  await expect(page.locator('.worn')).toContainText('Round shield')
  expect(errors).toEqual([])
})
