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
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced'] as const) {
      const draw = gl[name] as (...args: unknown[]) => void
      Object.assign(gl, {
        [name](this: WebGL2RenderingContext, ...args: unknown[]) {
          if (!('undrawn' in window)) draw.apply(this, args)
        },
      })
    }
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
  // Nothing but the compass is written over the world here, and no letters.
  await expect(page.locator('.hud .part:visible')).toHaveCount(0)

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
  // The gait follows the stick over a second or so (slower on a slow
  // runner), so give each state a few frames at a time to arrive.
  const settles = (pattern: RegExp) =>
    expect
      .poll(
        async () => {
          await frames(5)
          return motion()
        },
        { timeout: 60000, intervals: [50] },
      )
      .toMatch(pattern)
  await settles(/Jog/)
  // Ease the thumb back into the walking range. Chromium can coalesce
  // a single reversal into the preceding drag under software rendering.
  for (const y of [240, 252, 256, 260, 264]) {
    await touch('touchMove', [[90, y]])
    await frames(1)
  }
  await settles(/Walk/)
  await touch('touchEnd', [])
  await settles(/Idle/)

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

  // From here on only the panels are looked at. The world behind them runs on
  // but is no longer drawn: on a slow runner that alone took half the time.
  await page.evaluate(() => Object.assign(window, { undrawn: true }))

  // The bag: the stick and buttons step aside, its own cross closes it.
  await page.locator('#touch .bag').tap()
  await frames(8)
  await expect(page.locator('#inventory')).toBeVisible()
  await expect(page.locator('#touch .jump')).toBeHidden()
  await expect(page.locator('#touch .bag')).toBeHidden()
  await page.locator('#inventory .diamond').tap()
  await expect(page.getByRole('heading', { name: 'Bag' })).toBeInViewport()
  await page.getByRole('button', { name: 'Close', exact: true }).tap()
  await frames(8)
  await expect(page.locator('#inventory')).toBeHidden()
  await expect(page.locator('#touch .jump')).toBeVisible()

  // The compass is up, and a tap on the map sets a marker that a second tap
  // on the same spot takes away; Back closes the map.
  await expect(page.locator('#compass')).toBeVisible()
  await page.locator('#touch .map').tap()
  await frames(8)
  await expect(page.locator('#local-map')).toBeVisible()
  const sheet = (await page.locator('#local-map canvas').first().boundingBox())!
  const spot = { x: sheet.x + sheet.width * 0.5, y: sheet.y + sheet.height * 0.4 }
  const flags = async () =>
    page.locator('#local-map canvas').first().evaluate((c) => {
      // Gold diamonds are the only #e8b84c on the sheet.
      const { width, height } = c as HTMLCanvasElement
      const { data } = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height)
      let n = 0
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 0xe8 && data[i + 1] === 0xb8 && data[i + 2] === 0x4c) n++
      return n
    })
  expect(await flags()).toBe(0)
  await page.touchscreen.tap(spot.x, spot.y)
  await frames(4)
  expect(await flags()).toBeGreaterThan(40)
  await page.touchscreen.tap(spot.x, spot.y)
  await frames(4)
  expect(await flags()).toBe(0)
  await page.locator('#touch .back').tap()
  await frames(8)
  await expect(page.locator('#local-map')).toBeHidden()

  // A phone starts on low graphics without the glow pass, and the View
  // panel's own cross closes it, without the pause menu coming back over it.
  await expect(page.locator('#quality')).toHaveValue('Low')
  await expect(page.locator('#effects')).not.toBeChecked()
  await page.getByRole('button', { name: 'Menu' }).tap()
  await page.locator('#menu').getByRole('button', { name: 'View' }).tap()
  await frames(8)
  await expect(page.locator('#settings')).toBeVisible()
  await page.locator('#view-close').tap()
  await frames(8)
  await expect(page.locator('#settings')).toBeHidden()
  await expect(page.locator('#menu')).toBeHidden()
  expect(errors).toEqual([])
})
