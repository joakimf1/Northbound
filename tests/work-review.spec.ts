import { test, expect } from '@playwright/test'

for (const scene of ['forge', 'view-pier']) test('review '+scene, async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({width: 800, height: 480})
  const time = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({time})
  await page.clock.pauseAt(new Date(+time+10000))
  await page.goto('/#'+scene)
  await expect(page.locator('#pose option')).toHaveCount(6)
  await page.clock.fastForward(100)
  await page.getByRole('button', {name:'New Game'}).click()
  for (let i=0;i<8;i++) await page.clock.fastForward(100)
  await page.screenshot({path:info.outputPath(scene+'.png')})
  for (let i=0;i<5;i++) await page.clock.fastForward(100)
  await page.screenshot({path:info.outputPath(scene+'-later.png')})
  expect(errors).toEqual([])
})
