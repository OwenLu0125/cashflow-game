import { expect,test,type Page } from '@playwright/test'
import { watchErrors } from './helpers'

async function checkViewport(page:Page){
  const size=page.viewportSize()!
  expect(await page.evaluate(()=>({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }))).toEqual(size)
  for(const button of await page.locator('.rv button:visible').all()){
    await expect(button).toBeInViewport({ratio:1})
  }
}

for(const width of [390,1280]){
  test('revenge: phone and desktop decisions, ownership, restore, journal and replay '+width,async({page})=>{
    test.setTimeout(90000)
    const check=watchErrors(page)
    await page.setViewportSize({width,height:844})
    await page.goto('/revenge/')
    const click=async(id:string)=>page.getByTestId(id).click()
    await checkViewport(page)
    await click('rv-start')
    for(let i=0;i<21;i++){
      if(i===5){
        await page.reload()
        await click('rv-resume')
        await click('rv-log')
        await page.getByLabel('選擇紀錄').selectOption('0')
        await expect(page.locator('dialog')).toContainText('我女朋友怕冷')
        await page.keyboard.press('Escape')
      }
      const choice=width===390&&[4,9,14,19].includes(i)?2:0
      await expect(page.locator('.rv-kicker span')).toContainText(String(i+1).padStart(2,'0')+' / 21')
      if(await page.getByTestId('rv-options').isVisible())await click('rv-options')
      await checkViewport(page)
      await page.waitForTimeout(280)
      await click('rv-pick-'+choice)
    }
    await checkViewport(page)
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

test('small screens paginate text and keep all five decisions reachable after rotation', async ({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto('/revenge/')
  await page.getByTestId('rv-start').click()
  const reader=page.locator('article .rv-prose')
  const firstLine=reader.locator('p').first()
  const lastLine=reader.locator('p').last()
  await expect(firstLine).toBeInViewport()
  await expect(lastLine).not.toBeInViewport()
  const next=page.getByTestId('rv-next')
  for(let i=0;i<10&&await next.isEnabled();i++)await next.click()
  await expect(lastLine).toBeInViewport()
  await expect(firstLine).not.toBeInViewport()
  await page.getByRole('button',{name:/上一頁/}).click()
  await expect(next).toBeEnabled()
  await page.mouse.wheel(0,900)
  await checkViewport(page)
  expect(await page.evaluate(()=>scrollY)).toBe(0)
  await page.evaluate(()=>{
    // Passing on each earlier acquisition leaves all three catch-up offers available.
    localStorage.setItem('cq.revenge.v1',JSON.stringify([0,0,0,0,3,0,0,0,0,3,0,0,0,0,3,0,0,0]))
  })
  await page.reload()
  await page.getByTestId('rv-resume').click()
  await page.getByTestId('rv-options').click()
  await expect(page.locator('dialog .rv-choices button')).toHaveCount(5)
  await checkViewport(page)
  await page.setViewportSize({width:568,height:320})
  await checkViewport(page)
  await page.waitForTimeout(280)
  await page.getByTestId('rv-pick-4').click()
  await expect(page.locator('.rv-kicker span')).toHaveText('20 / 21')
})
