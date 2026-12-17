import { expect,test } from '@playwright/test'
import { watchErrors } from './helpers'

for(const width of [390,1280]){
  test('revenge: phone and desktop decisions, ownership, restore, journal and replay '+width,async({page})=>{
    test.setTimeout(90000)
    const check=watchErrors(page)
    await page.setViewportSize({width,height:844})
    await page.goto('/revenge/')
    const click=async(id:string)=>page.getByTestId(id).click()
    await click('rv-start')
    for(let i=0;i<21;i++){
      if(i===5){
        await page.reload()
        await click('rv-resume')
        await click('rv-log')
        await page.locator('dialog summary').last().click()
        await expect(page.locator('dialog')).toContainText('我女朋友怕冷')
        await page.keyboard.press('Escape')
      }
      const choice=width===390&&[4,9,14,19].includes(i)?2:0
      await expect(page.locator('.rv-kicker span')).toContainText(String(i+1).padStart(2,'0')+' / 21')
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
      await page.waitForTimeout(280)
      await click('rv-pick-'+choice)
    }
    await expect(page.locator('.rv-board .held')).toHaveCount(4)
    await expect(page.locator('.rv h2')).toContainText(width===390?'替別人':'姓沈')
    await page.getByText('收起紅單',{exact:false}).click()
    await page.getByText('重新開始',{exact:true}).click()
    await page.getByText('取消',{exact:true}).click()
    await expect(page.getByTestId('rv-resume')).toContainText('重看結局')
    expect(await page.evaluate(()=>localStorage.getItem('cq.life.1'))).toBeNull()
    check()
  })
}

test('the direct revenge route links back to the original game', async ({page})=>{
  await page.goto('/revenge/')
  await page.getByRole('button',{name:/其他模式/}).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByTestId('btn-new-run')).toBeVisible()
})
