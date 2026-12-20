import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

// Property in the running game (docs/PROPERTY.md): a save from Day 3 of
// Summer that owns the færing, the storehouse and the flock, has Arne fishing,
// two shares in the Raven and live cod in the well. The estate settles the
// days since the save on the first two-second beat and says so in one toast;
// the journal's Estate section shows the hand, the knarr, the well and a
// 30-stack chest. Fails on any page or console error.
function propertySave() {
  const save = JSON.parse(readFileSync(new URL('./fixtures/save-v3.json', import.meta.url), 'utf8'))
  // The fixture is day 32 at 14:20 and already holds the smallholding.
  Object.assign(save.data.world, {
    'ravnhavn:player/improvements': ['own-boat', 'faering', 'storehouse', 'flock'],
    'ravnhavn:player/hand': [30, 39, 'fish'],
    'ravnhavn:hall/knarr-shares': [4, 5],
    'ravnhavn:hall/knarr-owed': 64,
    'ravnhavn:player/fish-well': 7,
    // Days 29–31 are still to settle: voyage 4 comes home, and Arne fishes on 30 and 31.
    'ravnhavn:player/estate-day': 28,
  })
  return Buffer.from(JSON.stringify(save))
}

const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

test('an imported estate settles, says so once and fills the journal', async ({ page }) => {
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
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    menu.getByRole('button', { name: 'Import save' }).click(),
  ])
  await chooser.setFiles({ name: 'northbound-estate.json', mimeType: 'application/json', buffer: propertySave() })
  await expect(menu).toBeHidden()

  // Run play until the first beat has settled the estate.
  const seen: string[] = []
  for (let i = 0; i < 60 && !seen.some((t) => /Raven is home/.test(t)); i++) {
    await page.clock.fastForward(100)
    const text = await toast(page)
    if (text && text !== seen.at(-1)) seen.push(text)
  }
  const news = seen.find((t) => /Raven is home/.test(t)) ?? seen.join(' | ')
  expect(news).toMatch(
    /^The Raven is home\. Hallvard holds \d+ silver for you\. Your smallholding: 3 wool and \d+ dried fish into the chest\.$/,
  )

  await page.keyboard.press('KeyL')
  // The estate is on the journal's third page.
  await page.locator('#journal').getByRole('button', { name: 'Skills & estate' }).click()
  const estate = page.locator('#journal .journal-estate')
  await expect(estate).toBeVisible()
  const lines = await estate.locator('li').allTextContents()
  expect(lines.slice(0, 5)).toEqual([
    'Arne · Fishes with your boat, 8 paid days left.',
    'The Raven · 2 of her shares are yours. She is at sea, due home on Day 7 of Summer.',
    expect.stringMatching(/^Hallvard holds \d+ silver from the Raven for you\.$/),
    'Your færing · 7 cod alive in the well.',
    'Smallholding chest · 3 of 30 stacks used.',
  ])
  expect(lines.slice(5).join('\n')).toMatch(/of Summer · 1 wool and \d+ dried fish into the chest\./)
  expect(lines.slice(5).join('\n')).toMatch(/Day 30 of Spring · The Raven is home/)
  await expect(page.locator('#journal .journal-ideas')).not.toContainText('Arne would work for you')
  await expect(page.locator('#journal .journal-kit')).toContainText('A færing with a fish well')
  await page.keyboard.press('KeyL')
  await expect(page.locator('#journal')).toBeHidden()
  expect(errors).toEqual([])
})
