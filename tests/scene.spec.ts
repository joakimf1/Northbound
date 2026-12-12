import { PNG } from 'pngjs'
import { test, expect } from '@playwright/test'

test('renders the fjord and handles desktop controls', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toBeHidden()
  await expect(page.locator('#motion')).toContainText('Idle', {
    timeout: 30000,
  })
  await page.keyboard.press('F3')
  await expect(page.locator('output')).toContainText(/[1-9]\d* draws/, {
    timeout: 30000,
  })
  await page.getByRole('button', { name: 'Stats' }).click()
  await expect(page.locator('output')).toBeHidden()
  const initial = PNG.sync.read(
    await page.screenshot({ path: info.outputPath('fjord.png') }),
  )
  // Sample the mountain skyline away from the animated water and DOM.
  function skyline(image: PNG) {
    const samples: number[] = []
    for (let y = 128; y < 260; y += 8) {
      for (let x = 40; x < 1040; x += 10) {
        samples.push(image.data[4 * (image.width * y + x)]!)
      }
    }
    return samples
  }
  const before = skyline(initial)
  expect(Math.max(...before) - Math.min(...before)).toBeGreaterThan(60)
  await page.mouse.move(540, 340)
  await page.mouse.down()
  await page.mouse.move(650, 310)
  await page.mouse.up()
  await expect
    .poll(
      async () => {
        const after = skyline(PNG.sync.read(await page.screenshot()))
        return after.filter((value, i) => Math.abs(value - before[i]!) > 12)
          .length
      },
      { timeout: 40000 },
    )
    .toBeGreaterThan(100)
  await page.mouse.wheel(0, -150)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await page.setViewportSize({ width: 880, height: 550 })
  await expect(page.locator('canvas')).toHaveAttribute('width', '880')
  await page.keyboard.press('t')
  const state = page.locator('#motion')
  await expect(state).toContainText('stairs')
  await page.keyboard.down('w')
  await expect(state).toContainText('Jog')
  await page.keyboard.press('Space')
  await expect(state).toContainText('Airborne')
  await page.keyboard.up('w')
  await expect(state).toContainText('Idle')
  await page.keyboard.press('g')
  await expect(state).toContainText('Auto')
  await page.keyboard.press('r')
  await expect(state).toHaveText('Idle · 0.0 m/s')
  await page.getByRole('button', { name: 'Controls & poses' }).click()
  await page.locator('select').selectOption('Walk')
  await expect(state).toHaveText('Inspect · Walk')
  await page.getByRole('button', { name: 'Pause pose' }).click()
  await expect(page.getByRole('button', { name: 'Resume pose' })).toBeVisible()
  expect(errors).toEqual([])
})
