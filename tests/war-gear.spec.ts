import { test, expect, type Page } from '@playwright/test'

// The helmets, shields and guards of src/items/war-gear.ts in the real page:
// worn from the bag, each in its own frame and with its own model, or with a
// stand-in while the file with the models cannot be had.
const gear = [
  'Fur-trimmed hat', 'Leather cap', 'Mail coif', 'Nasal helmet', 'Spectacle helmet', 'Crested helmet',
  'Hide targe', 'Ship shield', 'Battered shield', 'Gilded shield', 'Iron-bound shield',
  'Leather bracers', 'Splinted bracers', 'Splinted greaves',
]

async function open(page: Page) {
  const messages: string[] = []
  page.on('pageerror', (error) => messages.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('models unavailable')) messages.push(message.text())
  })
  await page.addInitScript(() => {
    // The scene, the rigs and the gear are updated as ever, only not drawn.
    const gl = WebGL2RenderingContext.prototype
    gl.drawArrays = gl.drawArraysInstanced = gl.drawElements = gl.drawElementsInstanced = () => {}
    localStorage.setItem('northbound.view.v1', JSON.stringify({ chosen: true, quality: 'Low', effects: false }))
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(+now + 10000))
  await page.goto('/#war-gear')
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  await page.clock.fastForward(200)
  await page.keyboard.press('i')
  await expect(page.locator('#inventory')).toBeVisible()
  await page.keyboard.press('b')
  return messages
}

const inBag = (page: Page, name: string) => page.locator(`.slot[title="${name}"]`)
const frame = (page: Page, title: string) => page.locator(`.frame[title="${title}"]`)
async function equip(page: Page, name: string, slot: string) {
  await inBag(page, name).click()
  await page.getByRole('button', { name: 'Equip', exact: true }).click()
  await expect(frame(page, `${slot}: ${name}`)).toHaveCount(1)
  await expect(inBag(page, name)).toHaveCount(0)
}

test('helmets, shields and guards are worn from the bag', async ({ page }, testInfo) => {
  const file = page.waitForResponse('**/assets/items/war-gear.glb')
  const messages = await open(page)
  expect((await file).ok()).toBe(true)
  for (const name of gear) await expect(inBag(page, name)).toHaveCount(1)

  // One helmet makes way for the next.
  await equip(page, 'Nasal helmet', 'Head')
  await equip(page, 'Spectacle helmet', 'Head')
  await expect(inBag(page, 'Nasal helmet')).toHaveCount(1)
  await equip(page, 'Sword', 'Main hand')
  await equip(page, 'Iron-bound shield', 'Off hand')
  await equip(page, 'Ship shield', 'Off hand')
  await equip(page, 'Splinted bracers', 'Hands')
  await equip(page, 'Splinted greaves', 'Feet')
  await page.screenshot({ path: testInfo.outputPath('worn.png') })

  // The new shields can be painted as the round one can.
  await frame(page, 'Off hand: Ship shield').click()
  const fjord = page.locator('.swatch[title="Fjord"], .swatch[aria-label="Fjord"]')
  await fjord.click()
  await expect(fjord).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Close Off hand' }).click()
  // Greaves lie over the shoes, which show again without them.
  await frame(page, 'Feet: Splinted greaves').click()
  await page.getByRole('button', { name: 'Unequip', exact: true }).click()
  await expect(frame(page, 'Feet: Splinted greaves')).toHaveCount(0)
  await page.keyboard.press('i')
  await expect(page.locator('#inventory')).toBeHidden()

  // Guarded and struck with, sword drawn and shield up.
  await page.keyboard.down('b')
  for (let i = 0; i < 6; i++) await page.clock.fastForward(100)
  await page.keyboard.press('z')
  for (let i = 0; i < 12; i++) await page.clock.fastForward(100)
  await page.keyboard.up('b')
  expect(messages).toEqual([])
})

test('stand-ins are worn where the models cannot be had', async ({ page }) => {
  await page.route('**/assets/items/war-gear.glb', (route) => route.abort())
  const messages = await open(page)
  await equip(page, 'Crested helmet', 'Head')
  await equip(page, 'Gilded shield', 'Off hand')
  await equip(page, 'Leather bracers', 'Hands')
  await page.keyboard.press('i')
  for (let i = 0; i < 4; i++) await page.clock.fastForward(100)
  // The file that failed is all there is to tell.
  expect(messages.filter((text) => !/war-gear|ERR_FAILED/.test(text))).toEqual([])
  expect(messages.some((text) => text.includes('Item models unavailable: northbound:war-gear'))).toBe(true)
})
