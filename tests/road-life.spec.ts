import {expect,test} from '@playwright/test'

for(const view of ['waypost','harbour-dusk'])test('Road life · '+view,async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const now=new Date('2026-01-01T00:00:00Z')
  await page.setViewportSize({width:960,height:560})
  await page.clock.install({time:now})
  await page.clock.pauseAt(new Date(+now+10000))
  await page.goto('/#'+view)
  await expect(page.locator('#pose option')).toHaveCount(6)
  await page.clock.fastForward(100)
  await page.getByRole('button',{name:'New Game'}).click()
  for(let i=0;i<6;i++)await page.clock.fastForward(100)
  await expect(page.locator('body > header h1')).toHaveText(view==='waypost'?'Hrafnfjord':'Vikstrand')
  if(view==='waypost'){
    const hint=await page.locator('#road-work .part').first().boundingBox()
    // Low in the picture, on one line, so the road ahead stays clear.
    expect(hint!.y).toBeGreaterThan(490)
  }
  await page.screenshot({path:info.outputPath(view+'.png')})
  if(view==='waypost')await expect(page.locator('#road-work')).toContainText('Ironwood 810 m')
  expect(errors).toEqual([])
})
