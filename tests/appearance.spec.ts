import { test, expect } from '@playwright/test'

test('a traveller is dressed before he sets out, and is as he was left', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 980, height: 620 })
  await page.addInitScript(() => localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false })))
  // The world behind the menu stands still; the preview draws when something is chosen.
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  const row = (name: string) => page.getByRole('group', { name: new RegExp('^' + name + '($| )') })
  const choose = async (name: string, choice: string) => {
    const it = row(name).getByRole('button', { name: choice, exact: true })
    await it.click()
    await expect(it).toHaveAttribute('aria-pressed', 'true')
  }
  const chosen = (name: string, choice: string) => expect(row(name).getByRole('button', { name: choice, exact: true })).toHaveAttribute('aria-pressed', 'true')
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('northbound.traveller.v1') ?? 'null'))
  const picture = () => page.getByLabel('Traveller preview').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
  /** Chooses, and waits until he has it on: his clothes are fetched when they are first worn. */
  const wear = async (name: string, choice: string) => {
    const before = await picture()
    await choose(name, choice)
    await expect.poll(async () => (await picture()) !== before).toBe(true)
  }

  await page.goto('/#market')
  await page.getByRole('button', { name: 'Create character' }).click()
  await wear('Hair', 'Shaven head')
  await page.getByRole('button', { name: 'Cancel' }).click()
  expect(await saved()).toBeNull()

  await page.getByRole('button', { name: 'Create character' }).click()
  await chosen('Hair', 'Swept back')
  await wear('Hair', 'High tail')
  await wear('Hair colour', 'Raven')
  await wear('Beard', 'Braided')
  await page.screenshot({ path: testInfo.outputPath('hair.png') })
  await page.getByRole('button', { name: 'Clothes' }).click()
  // The cloth he has over his shoulders comes off, and there is nothing of it to dye.
  await expect(row('Dye of the cloak')).toBeVisible()
  await wear('Shoulders and cloak', 'No cloak')
  await expect(row('Dye of the cloak')).toBeHidden()
  await wear('Tunic', 'Mail shirt')
  await wear('Trousers and shoes', 'Feast trousers')
  await wear('Shoulders and cloak', 'Voyager’s cloak')
  await wear('Dye of the cloak', 'Madder')
  await page.screenshot({ path: testInfo.outputPath('clothes.png') })
  await page.getByRole('button', { name: 'Apply' }).click()
  const look = { hairstyle: 'Tail', hair: 'Raven', beard: 'Braided', tunic: 'Mail', trousers: 'Feast', cloak: 'Voyager', cloakDye: 'Madder', build: 'Regular' }
  expect(await saved()).toMatchObject(look)

  await page.reload()
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await page.clock.fastForward(200)
  await page.keyboard.press('i')
  await page.getByRole('button', { name: 'Appearance', exact: true }).click()
  await chosen('Hair', 'High tail')
  await chosen('Beard', 'Braided')
  await page.getByRole('button', { name: 'Clothes' }).click()
  await chosen('Tunic', 'Mail shirt')
  await chosen('Trousers and shoes', 'Feast trousers')
  await chosen('Dye of the cloak', 'Madder')
  expect(await saved()).toMatchObject(look)
  expect(errors).toEqual([])
})
