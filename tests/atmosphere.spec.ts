import { test, expect } from '@playwright/test'
import { PNG } from 'pngjs'

for (const view of ['cascade','market']) {
  test('seasonal water and ground at the '+view, async ({page},info) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type()==='error') errors.push(m.text()) })
    await page.setViewportSize({width:800,height:480})
    const time = new Date('2026-01-01T00:00:00Z')
    await page.clock.install({time})
    await page.clock.pauseAt(new Date(+time+10000))
    await page.goto('/#view-'+view)
    await expect(page.locator('#pose option')).toHaveCount(6)
    await page.clock.fastForward(100)
    await page.getByRole('button',{name:'New Game'}).click()
    const set = async (id: string, value: string) => {
      await page.locator('#'+id).evaluate((node,v) => {
        (node as HTMLSelectElement).value = v
        node.dispatchEvent(new Event('change'))
      },value)
    }
    await page.locator('#hour').evaluate(node => {
      (node as HTMLInputElement).value = '720'
      node.dispatchEvent(new Event('input'))
    })
    const shot = async (name: string, frames: number) => {
      for(let i=0;i<frames;i++) await page.clock.fastForward(100)
      const data = await page.screenshot({path:info.outputPath(view+'-'+name+'.png')})
      expect(errors).toEqual([])
      return PNG.sync.read(data).data
    }
    await set('weather','Clear')
    await set('season','summer')
    const a = await shot('summer',12)
    if (view === 'cascade') await set('quality','Low')
    else {
      await set('season','autumn')
      await set('weather','Downpour')
      await shot('rain',24)
      await set('weather','Clear')
    }
    await set('season','winter')
    const b = await shot('winter',12)
    if (view === 'market') {
      await page.keyboard.down('w')
      await shot('tracks',10)
      await page.keyboard.up('w')
    }
    let changed = 0
    for (let i=0;i<a.length;i+=4) if (Math.abs(a[i]!-b[i]!)>25) changed++
    expect(changed).toBeGreaterThan(15000)
  })
}
