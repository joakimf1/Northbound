import { test, expect } from '@playwright/test'

test('review terrain at the falls and switch detail without moving', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({width: 800, height: 480})
  const time = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({time})
  await page.clock.pauseAt(new Date(+time+10000))
  await page.goto('/#view-falls')
  await expect(page.locator('#pose option')).toHaveCount(6)
  await page.clock.fastForward(100)
  await page.getByRole('button', {name:'New Game'}).click()
  await page.keyboard.press('F3')
  for (const quality of ['High', 'Low']) {
    await page.locator('#quality').evaluate((node, value) => {
      (node as HTMLSelectElement).value = value
      node.dispatchEvent(new Event('change'))
    }, quality)
    for (let i=0; i<(quality === 'High' ? 12 : 6); i++) await page.clock.fastForward(100)
    await expect(page.locator('output')).toContainText('triangles')
    await page.screenshot({path:info.outputPath('falls-'+quality+'.png')})
  }
  expect(errors).toEqual([])
})
