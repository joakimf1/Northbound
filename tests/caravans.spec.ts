import { test,expect } from '@playwright/test'

for(const view of ['caravan','ambush'])test('Hrafnfjord road · '+view,async({page},info)=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('Road actor unavailable'))errors.push(m.text())})
  const now=new Date('2026-01-01T00:00:00Z')
  await page.setViewportSize({width:960,height:560})
  await page.clock.install({time:now})
  await page.clock.pauseAt(new Date(+now+10000))
  await page.goto('/#'+view)
  await expect(page.locator('#pose option')).toHaveCount(6)
  await page.clock.fastForward(100)
  await page.getByRole('button',{name:'New Game'}).click()
  const frames=async(n:number)=>{for(let i=0;i<n;i++)await page.clock.fastForward(100)}
  await frames(7)
  const hint=page.locator('#road-traffic')
  await page.screenshot({path:info.outputPath(view+'.png')})
  if(view==='caravan'){
    await expect(hint).toContainText('Escort')
    await page.keyboard.press('p')
    await frames(1)
    await expect(hint).toHaveText(/^Escort · \d+ of \d+ m/)
    await page.keyboard.press('y')
    await expect(page.locator('#trade-panel')).toContainText('Salt road')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Shift+p')
    await frames(1)
    await page.keyboard.press('l')
    await expect(page.locator('#journal')).toContainText('Wanted for robbery')
  }else{
    // The raider's name and health stand over him, and nothing is said.
    await expect(page.locator('.combat-meter:visible').first()).toBeVisible()
    await expect(hint).toBeHidden()
  }
  expect(errors).toEqual([])
})
