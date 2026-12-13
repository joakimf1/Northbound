import { test, expect } from '@playwright/test'

// A phone held sideways: the touch controls appear, the stick walks the
// traveller, a finger on the view turns it, the buttons work and step aside
// for the inventory. Fails on any page or console error.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true })

test('touch controls move, act and give way to panels', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const now = new Date('2026-01-01T12:00:00Z')
  await page.clock.install({ time: now })
  await page.clock.pauseAt(new Date(now.getTime() + 10000))
  const frames = async (count = 1) => {
    for (let i = 0; i < count; i++) await page.clock.fastForward(50)
  }
  await page.goto('/#view-pasture')
  await page.getByRole('button', { name: 'New Game' }).tap()
  await expect(page.locator('#menu')).toBeHidden()
  await frames(4)
  await expect(page.locator('#touch')).toBeVisible()
  await expect(page.locator('#touch .jump')).toBeVisible()
  // On a touch screen the keyboard help gives way.
  await expect(page.locator('#guide')).toBeHidden()

  const cdp = await context.newCDPSession(page)
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    points: [number, number][],
  ) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    })
  const motion = () => page.locator('#motion').textContent()

  // Push the stick all the way: a jog. Lightly: a walk.
  await touch('touchStart', [[90, 280]])
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', [[90, 280 - i * 10]])
    await frames(1)
  }
  await frames(10)
  expect(await motion()).toMatch(/Jog/)
  // Ease the thumb back into the walking range. Chromium can coalesce
  // a single reversal into the preceding drag under software rendering.
  for (const y of [240, 252, 256, 260, 264]) {
    await touch('touchMove', [[90, y]])
    await frames(1)
  }
  await frames(5)
  expect(await motion()).toMatch(/Walk/)
  await touch('touchEnd', [])
  await frames(10)
  expect(await motion()).toMatch(/Idle/)

  // A drag on the view turns it (the traveller stays put).
  const before = await page.screenshot()
  await touch('touchStart', [[600, 150]])
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', [[600 - i * 20, 150]])
    await frames(1)
  }
  await touch('touchEnd', [])
  await frames(4)
  expect(Buffer.compare(before, await page.screenshot())).not.toBe(0)
  expect(await motion()).toMatch(/Idle/)

  // Jump.
  await page.locator('#touch .jump').tap()
  await frames(3)
  expect(await motion()).toMatch(/Airborne|Jump|Land/)
  await frames(12)

  // The bag: the stick and buttons step aside, Back closes it.
  await page.locator('#touch .bag').tap()
  await frames(8)
  await expect(page.locator('#inventory')).toBeVisible()
  await expect(page.locator('#touch .jump')).toBeHidden()
  await page.locator('#touch .back').tap()
  await frames(8)
  await expect(page.locator('#inventory')).toBeHidden()
  await expect(page.locator('#touch .jump')).toBeVisible()

  // A phone starts on low graphics without the glow pass, and Back closes
  // the View panel instead of opening the pause menu over it.
  await expect(page.locator('#quality')).toHaveValue('Low')
  await expect(page.locator('#effects')).not.toBeChecked()
  await page.locator('#touch .settings').tap()
  await frames(8)
  await expect(page.locator('#settings')).toBeVisible()
  await page.locator('#touch .back').tap()
  await frames(8)
  await expect(page.locator('#settings')).toBeHidden()
  await expect(page.locator('#menu')).toBeHidden()
  expect(errors).toEqual([])
})
