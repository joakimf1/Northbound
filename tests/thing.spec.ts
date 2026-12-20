import { test, expect, type Page } from '@playwright/test'

// The Thing (src/npc/thing.ts) in the running game: the #thing start puts a
// cottar outside the hall at 12:15 on Day 10 of Spring. The first beat of
// play announces the Thing and its case, and the journal tells the player to
// ask Hallvard. Fails on any page or console error.
const toast = (page: Page) =>
  page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('#toast')
    return element && !element.hidden ? (element.textContent ?? '') : ''
  })

test('the Thing is announced as it gathers, and the journal points to Hallvard', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  await page.goto('/#thing')
  await page.locator('#menu').getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()

  const seen: string[] = []
  for (let i = 0; i < 60 && !seen.some((t) => /Thing/.test(t)); i++) {
    await page.clock.fastForward(100)
    const text = await toast(page)
    if (text && text !== seen.at(-1)) seen.push(text)
  }
  expect(seen.find((t) => /Thing/.test(t)) ?? seen.join(' | ')).toBe(
    'The Thing gathers in Hallvard’s hall until evening: Ottar against Eirik.',
  )

  await page.keyboard.press('KeyL')
  const journal = page.locator('#journal')
  await expect(journal).toBeVisible()
  await expect(journal.locator('h2')).toHaveText('Day 10 of Spring')
  await expect(journal.locator('.journal-ideas')).toContainText('The Thing is gathered in his hall until 18:00')
  await page.keyboard.press('KeyL')
  expect(errors).toEqual([])
})
