import { test, expect } from '@playwright/test'

test('the journal and the pack work with the armoury', async ({ page }, testInfo) => {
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
  const journal = page.getByRole('region', { name: 'Journal' })
  // One small button lies over the world; the pages are behind it.
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.locator('#menu').getByRole('button', { name: 'Journal', exact: true }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await expect(journal).toBeVisible()
  await journal.getByRole('button', { name: 'People' }).click()
  await expect(journal.locator('.journal-jobs')).toBeHidden()
  await journal.getByRole('button', { name: 'Skills & estate' }).click()
  await expect(journal.locator('.journal-skills')).toBeVisible()
  await journal.getByRole('button', { name: 'Tasks' }).click()
  await expect(journal.getByText('On hand')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(journal).toBeHidden()
  await page.keyboard.press('l')
  await expect(journal).toBeVisible()
  await page.keyboard.press('l')
  await expect(journal).toBeHidden()
  async function equip(name: string) {
    await page.locator('.slot[title="'+name+'"]').click()
    await page.getByRole('button',{ name:'Equip', exact:true }).click()
    await expect(page.locator('.worn')).toContainText(name)
  }
  // The bag stays shut until it is asked for.
  const openBag = async () => {
    await page.keyboard.press('i')
    await expect(page.locator('#inventory')).toBeVisible()
    await expect(page.locator('#inventory .drawer')).toHaveCount(0)
    await page.keyboard.press('b')
  }
  await openBag()
  await expect(page.locator('#inventory')).toContainText(/\d+ of \d+ pack spaces/)
  await expect(page.locator('.pack-portrait')).toBeVisible()
  await page.getByRole('button', { name: 'Supplies' }).click()
  await expect(page.locator('.slot[title="Dane axe"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Gear', exact: true }).click()
  await equip('Round shield')
  await page.locator('.slot[title="Dane axe"]').click()
  await expect(page.locator('#inventory')).toContainText('Your off-hand item goes back in the bag.')
  await expect(page.getByRole('heading', { name: 'Bag' })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Equip', exact: true })).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('pack.png') })
  await equip('Dane axe')
  // Both hands are on it: the shield is back in the bag, and its frame says why.
  await expect(page.locator('.worn')).not.toContainText('Round shield')
  await expect(page.locator('.slot[title="Round shield"]')).toHaveCount(1)
  await expect(page.locator('.frame[title="Off hand: Both hands on the Dane axe"]')).toHaveClass(/taken/)
  await page.keyboard.press('i')
  await page.keyboard.press('3')
  await frames(25)
  await openBag()
  await equip('Bearded axe')
  await equip('Round shield')
  await page.keyboard.press('i')
  await page.keyboard.down('b')
  await frames(6)
  await page.keyboard.press('z')
  await frames(12)
  await page.keyboard.up('b')
  await openBag()
  await equip('Throwing spear')
  await page.keyboard.press('i')
  await page.keyboard.press('4')
  await frames(14)
  await page.keyboard.press('i')
  await expect(page.locator('.worn')).not.toContainText('Throwing spear')
  await expect(page.locator('.worn')).toContainText('Round shield')
  expect(errors).toEqual([])
})
