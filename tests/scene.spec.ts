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
  // Step the production render loop deterministically. Software WebGL on CI
  // otherwise queues expensive, unrelated reflections between interactions.
  const now = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  const frames = async (count = 1) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(100)
  }
  await page.goto('/')
  await expect(page.locator('#pose option')).toHaveCount(6)
  await frames()
  await expect(page.getByRole('alert')).toBeHidden()
  await expect(page.locator('#motion')).toContainText('Idle', {
    timeout: 30000,
  })
  // The main menu comes first; start a new game to take control.
  await page.getByRole('button', { name: 'New Game' }).click()
  await expect(page.locator('#menu')).toBeHidden()
  // A plain start comes ashore with the arrival card (src/ui/arrival.ts).
  await page.getByRole('button', { name: 'Step ashore' }).click()
  await page.keyboard.press('F3')
  await frames(5)
  await expect(page.locator('output')).toContainText(/[1-9]\d* draws/, {
    timeout: 30000,
  })
  await page.keyboard.press('F3')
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
  await frames()
  const after = skyline(
    PNG.sync.read(
      await page.screenshot({ path: info.outputPath('orbit.png') }),
    ),
  )
  expect(
    after.filter((value, i) => Math.abs(value - before[i]!) > 12).length,
  ).toBeGreaterThan(100)
  // Holding Q swings the camera round; E swings it back.
  await page.keyboard.down('q')
  await frames(5)
  await page.keyboard.up('q')
  await frames(2)
  const swung = skyline(
    PNG.sync.read(await page.screenshot({ path: info.outputPath('q.png') })),
  )
  expect(
    swung.filter((value, i) => Math.abs(value - after[i]!) > 12).length,
  ).toBeGreaterThan(100)
  await page.keyboard.down('e')
  await frames(5)
  await page.keyboard.up('e')
  await frames(2)
  await page.keyboard.press('m')
  await expect(
    page.getByRole('region', { name: 'Map of Ravnhavn' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('region', { name: 'Map of Ravnhavn' }),
  ).toBeHidden()
  // The View panel stands beside the world, behind the menu button.
  const viewPanel = async () => {
    await page.getByRole('button', { name: 'Menu', exact: true }).click()
    await page.locator('#menu').getByRole('button', { name: 'View', exact: true }).click()
    await expect(page.locator('#settings')).toBeVisible()
  }
  await viewPanel()
  await page.locator('#rate').selectOption('0')
  await page.locator('#hour').press('Home')
  await page.locator('#season').selectOption('winter')
  await frames()
  await expect(page.locator('#hour-label')).toHaveText('00:00')
  await expect(page.locator('#season')).toHaveValue('winter')
  await page.locator('#season').selectOption('spring')
  await page.locator('#hour').fill('465')
  await expect(page.locator('#hour-label')).toHaveText('07:45')
  await page.locator('#rate').selectOption('1')
  await expect(page.locator('#weather option')).toHaveCount(8)
  await page.locator('#weather').selectOption('Rain')
  await frames()
  await page.locator('#ambience').uncheck()
  await page.locator('#weather').selectOption('Clear')
  for (const [name, width] of [
    ['Low', 810],
    ['Medium', 1080],
    ['Ultra', 1080],
    ['High', 1080],
  ] as const) {
    await page.locator('#quality').selectOption(name)
    await frames()
    await expect(page.locator('canvas[data-engine]')).toHaveAttribute(
      'width',
      String(width),
    )
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('northbound.view.v1')!).quality,
      ),
    ).toBe(name)
  }
  for (const v of ['1', '-1', '0']) {
    await page.keyboard.press('v')
    await expect(page.locator('#framing')).toHaveValue(v)
    await frames()
  }
  await page.locator('#fov').press('End')
  await expect(page.locator('#degrees')).toHaveText('78°')
  await page.locator('#effects').uncheck()
  await frames()
  await page.locator('#effects').check()
  await page.locator('#sound').uncheck()
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('northbound.view.v1')!),
  )
  expect(saved).toMatchObject({
    fov: 78,
    framing: '0',
    sound: false,
    effects: true,
  })
  await page.locator('#sound').check()
  await page.locator('#hide').click()
  await expect(page.locator('header')).toBeHidden()
  await page.keyboard.press('u')
  await expect(page.locator('header')).toBeVisible()
  await page.mouse.wheel(0, -150)
  await viewPanel()
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(page.locator('#fov')).toHaveValue('58')
  await page.setViewportSize({ width: 880, height: 550 })
  await expect(page.locator('canvas[data-engine]')).toHaveAttribute(
    'width',
    '880',
  )
  await page.keyboard.press('t')
  await frames(1)
  const state = page.locator('#motion')
  await expect(state).toContainText('stairs')
  await page.keyboard.down('w')
  await frames(2)
  await expect(state).toContainText('Jog')
  await page.keyboard.press('Space')
  await frames(1)
  await expect(state).toContainText('Airborne')
  await page.keyboard.up('w')
  await frames(10)
  await expect(state).toContainText('Idle')
  await page.keyboard.press('g')
  await frames(1)
  await expect(state).toContainText('Auto')
  await page.keyboard.press('r')
  await frames(1)
  await expect(state).toHaveText('Idle · 0.0 m/s')
  if (await page.locator('#settings').isHidden()) await viewPanel()
  await page.locator('#pose').selectOption('Walk')
  await frames(2)
  await expect(state).toHaveText('Inspect · Walk')
  await page.getByRole('button', { name: 'Pause pose' }).click()
  await expect(page.getByRole('button', { name: 'Resume pose' })).toBeVisible()
  expect(errors).toEqual([])
})
