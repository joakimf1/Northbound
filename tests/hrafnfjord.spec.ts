import { test,expect } from '@playwright/test'

for(const view of ['view-pier','ironwood'])test('Hrafnfjord from '+view,async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('Worker model unavailable'))errors.push(m.text())})
  const now=new Date('2026-01-01T00:00:00Z')
  await page.setViewportSize({width:900,height:540})
  await page.clock.install({time:now})
  await page.clock.pauseAt(new Date(+now+10000))
  await page.goto('/#'+view)
  await expect(page.locator('#pose option')).toHaveCount(6)
  await page.clock.fastForward(100)
  await page.getByRole('button',{name:'New Game'}).click()
  const frames=async(n:number)=>{for(let i=0;i<n;i++)await page.clock.fastForward(100)}
  await frames(4)
  const hint=page.locator('#road-work')
  if(view==='view-pier'){
    await expect(hint).toContainText('to Vikstrand')
    await page.keyboard.press('n')
    await frames(10)
    await expect(hint).toContainText('to Ravnhavn')
  }else {
    await frames(7)
    await expect(page.locator('body > header h1')).toHaveText('Ironwood')
  }
  await page.screenshot({path:info.outputPath(view+'.png')})
  await page.keyboard.press('m')
  await expect(page.locator('#local-map h2')).toHaveText(view==='view-pier' ? 'Vikstrand' : 'Ironwood')
  await page.screenshot({path:info.outputPath(view+'-chart.png')})
  await page.keyboard.press('m')
  if(view==='view-pier'){
    await page.keyboard.press('n')
    await frames(6)
    await expect(hint).toContainText('to Vikstrand')
  }
  expect(errors).toEqual([])
})
