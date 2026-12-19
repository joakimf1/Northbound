import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'

// Export the running game from the pause menu, then import saves from the
// main menu: an old version 1 save loads; a file that is not a save is
// refused with a note and the menu stays. Fails on any page or console error.
test('saves export and import through the menus', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/#market')
  const menu = page.locator('#menu')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(menu).toBeHidden()
  await page.clock.fastForward(200)

  await page.keyboard.press('Escape')
  await expect(menu.locator('h2')).toHaveText('Paused')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    menu.getByRole('button', { name: 'Export save' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^northbound-day-1-of-spring-year-1-\d\d-\d\d\.json$/)
  const exported = JSON.parse(readFileSync((await download.path())!, 'utf8'))
  expect(exported).toMatchObject({ format: 'northbound-save', version: 3, label: 'Exported save' })
  await expect(menu.locator('.note')).toHaveText(/^Exported northbound-day-1/)

  const importFile = async (name: string, buffer: Buffer) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      menu.getByRole('button', { name: 'Import save' }).click(),
    ])
    await chooser.setFiles({ name, mimeType: 'application/json', buffer })
  }

  await menu.getByRole('button', { name: 'Main menu' }).click()
  await expect(menu.getByRole('button', { name: 'Import save' })).toBeVisible()
  await importFile('not-a-save.json', Buffer.from('hello'))
  await expect(menu.locator('.note').last()).toHaveText('Save file is not valid JSON.')
  await expect(menu).toBeVisible()

  await importFile('northbound-old.json', readFileSync(new URL('./fixtures/save-v1.json', import.meta.url)))
  await expect(menu).toBeHidden()
  await expect(page.locator('#toast')).toHaveText('Save imported')
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal h2')).toHaveText('Day 3 of Summer')
  await page.keyboard.press('KeyL')

  // The import was kept: the main menu now offers it to continue.
  await page.keyboard.press('Escape')
  await menu.getByRole('button', { name: 'Main menu' }).click()
  await expect(menu.locator('.note').first()).toContainText('Day 3 of Summer, Year 1')
  expect(errors).toEqual([])
})
