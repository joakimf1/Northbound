import { test, expect, type Page } from '@playwright/test'

async function readout(page: Page) {
  const text = await page.locator('#character').innerText()
  const [x, y, z] = text.split('\n').at(-1)!.split(' ').map(Number)
  return { text, x: x!, y: y!, z: z! }
}

test('character lab moves the temporary avatar with desktop controls', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/lab/')
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
    timeout: 60000,
  })
  await expect(page.getByRole('alert')).toBeHidden()
  await expect(page.locator('#character')).toContainText('idle', {
    timeout: 30000,
  })
  const start = await readout(page)
  await page.screenshot({ path: info.outputPath('lab-start.png') })

  // Hold forward until the avatar has clearly moved toward negative Z.
  await page.keyboard.down('KeyW')
  await expect
    .poll(async () => (await readout(page)).z, { timeout: 30000 })
    .toBeLessThan(start.z - 2)
  await expect(page.locator('#character')).toContainText('jog')
  await page.keyboard.up('KeyW')
  await expect(page.locator('#character')).toContainText('idle', {
    timeout: 15000,
  })
  await page.screenshot({ path: info.outputPath('lab-moved.png') })

  // Auto-run continues without held keys and stops on a second press.
  const before = await readout(page)
  await page.keyboard.press('KeyR')
  await expect(page.locator('#character')).toContainText('auto-run on')
  await expect
    .poll(async () => (await readout(page)).z, { timeout: 30000 })
    .toBeLessThan(before.z - 1)
  await page.keyboard.press('KeyR')
  await expect(page.locator('#character')).toContainText('auto-run off')

  // Respawn returns to the start of the course.
  await page.getByRole('button', { name: 'Respawn' }).click()
  await expect
    .poll(async () => (await readout(page)).z, { timeout: 15000 })
    .toBeGreaterThan(start.z - 0.1)
  await page.getByRole('button', { name: /Frame cap/ }).click()
  await expect(page.getByRole('button', { name: /Frame cap/ })).toHaveText(
    'Frame cap: 30 fps',
  )
  expect(errors).toEqual([])
})
