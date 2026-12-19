import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'

// The long road in the running game (docs/LONG_TERM.md): a save from Day 3 of
// Summer whose owner holds the freehold, has two seasons of levy unpaid, and
// whose longhouse is finished at the end of Day 2. The estate settles Day 2
// on the first two-second beat and announces the hall in one toast. The
// journal shows the rank under the date, the overdue levy first under "On
// hand", the hall and its ledger line under Estate, and the feast idea.
// Fails on any page or console error.
function longRoadSave() {
  const save = JSON.parse(readFileSync(new URL('./fixtures/save-v3.json', import.meta.url), 'utf8'))
  // The fixture is day 32 at 14:20 and already holds the smallholding.
  Object.assign(save.data.world, {
    'ravnhavn:player/improvements': ['lower-field', 'freehold', 'own-boat', 'high-seat'],
    // All four stages started; the last stands from day 32.
    'ravnhavn:player/longhouse': [4, 32],
    // Owed from the first season: Spring and Summer, 30 silver each.
    'ravnhavn:hall/levy': [0, -1],
    // Day 31 (Day 2 of Summer) is still to settle.
    'ravnhavn:player/estate-day': 30,
  })
  return Buffer.from(JSON.stringify(save))
}

const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

test('a freeholder’s hall is announced, and the journal shows rank, levy and hall', async ({ page }) => {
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
  await chooser.setFiles({ name: 'northbound-hall.json', mimeType: 'application/json', buffer: longRoadSave() })
  await expect(menu).toBeHidden()

  // Run play until the first beat has settled the estate.
  const seen: string[] = []
  for (let i = 0; i < 60 && !seen.some((t) => /longhouse/.test(t)); i++) {
    await page.clock.fastForward(100)
    const text = await toast(page)
    if (text && text !== seen.at(-1)) seen.push(text)
  }
  expect(seen.find((t) => /longhouse/.test(t)) ?? seen.join(' | ')).toBe(
    'Your longhouse is finished: hearth, benches and door. The hall is yours to fill.',
  )

  await page.keyboard.press('KeyL')
  const journal = page.locator('#journal')
  await expect(journal).toBeVisible()
  await expect(journal.locator('.journal-rank')).toHaveText('Freeholder')
  await expect(journal.locator('.journal-jobs li').first()).toHaveText(
    'Hallvard · The hall’s levy is overdue: 60 silver. He sells you nothing until it is paid.',
  )
  const estate = await journal.locator('.journal-estate li').allTextContents()
  expect(estate[0]).toBe('Your longhouse · It stands. Hallvard will proclaim a feast in it once a season.')
  expect(estate.join('\n')).toMatch(/Day 2 of Summer · Your longhouse is finished/)
  await expect(journal.locator('.journal-ideas')).toContainText('Ask him to proclaim a feast in your hall')
  await expect(journal.locator('.journal-kit')).toContainText('The freehold of your land')
  await expect(journal.locator('.journal-kit')).toContainText('A carved high seat')
  await page.keyboard.press('KeyL')
  await expect(journal).toBeHidden()
  expect(errors).toEqual([])
})
