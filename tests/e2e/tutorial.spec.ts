import { expect, test } from '@playwright/test'
import { watchErrors } from './helpers'

for (const story of [false, true]) {
  const route = story ? '/revenge/' : '/'
  const key = story ? 'cq.revenge.v1' : 'cashflow-quest:save:v1'

  test(route+' practice is reversible, and never creates a real save', async ({ page }) => {
    const check = watchErrors(page)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(route)
    await page.getByRole('button', { name: '新手教學' }).click()
    const guide = page.locator('dialog.walk')
    const active = guide.locator('[data-walk-target]')
    const note = guide.locator('.walk-note')
    const start = story ? 'rv-start' : 'btn-new-run'
    await expect(active).toHaveAttribute('data-testid', start)
    await active.click()
    await note.getByText('上一步').click()
    await expect(active).toHaveAttribute('data-testid', start)
    await active.click()
    await note.getByText('重來').click()
    await expect(active).toHaveAttribute('data-testid', start)

    const visited: string[] = []
    for (let i = 0; i < 25; i++) {
      await expect(active).toBeInViewport({ ratio: 0.99 })
      await expect(note).toBeInViewport({ ratio: 0.99 })
      await expect.poll(() => guide.evaluate(root => {
        const rect = (s: string) => root.querySelector(s)?.getBoundingClientRect()
        const frame = rect('.walk-frame'), target = rect('[data-walk-target]'), tip = rect('.walk-note')
        return !!(frame && target && tip && Math.abs(frame.left+4-target.left) < 2 &&
          Math.abs(frame.top+4-target.top) < 2 && (frame.bottom <= tip.top || frame.top >= tip.bottom ||
            frame.right <= tip.left || frame.left >= tip.right))
      })).toBe(true)
      if (await note.getByText('完成教學').count()) break
      const id = await active.getAttribute('data-testid')
      if (id === (story ? 'rv-pick-0' : 'btn-event-A') && await note.getByText(/改找金主|改選搬家/).count()) {
        await note.getByRole('button', { name: story ? '改找金主' : '改選搬家' }).click()
        await expect(active).toHaveAttribute('data-testid', story ? 'rv-pick-2' : 'btn-event-B')
      }
      if (id === (story ? 'rv-log' : 'btn-loans')) {
        await page.setViewportSize({ width: 568, height: 320 })
      }
      visited.push(await active.getAttribute('data-testid') ?? await active.evaluate(el => el.tagName))
      if (await guide.locator('select[data-walk-target]').count()) await active.selectOption('4')
      else await active.click()
    }
    expect(visited).toEqual(expect.arrayContaining(story
      ? ['rv-start','rv-next','rv-options','rv-pick-1','rv-pick-2','rv-log','SELECT']
      : ['btn-new-run','profession-nurse','btn-buy-1','tab-board','btn-loans','btn-end-turn',
        'btn-settlement-skip','tab-event','btn-event-B','tab-market','btn-reroll']))
    await expect(note).toContainText(story ? '持股 88%' : '破圈進度')
    await note.getByText('完成教學').click()
    await expect(guide).toHaveCount(0)
    expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull()
    check()
  })

  test(route+' both lessons stay available after hiding the shortcut and during a live game', async ({ page }) => {
    const check = watchErrors(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(route)
    const settings = page.getByRole('button', { name: '設定', exact: true })
    const close = page.getByRole('button', { name: '關閉教學與設定' })
    await settings.click()
    await page.getByRole('checkbox', { name: /封面/ }).uncheck()
    await close.click()
    await page.reload()
    await expect(page.getByRole('button', { name: '新手教學' })).toHaveCount(0)
    if (story) {
      await page.getByTestId('rv-start').click()
      await page.getByTestId('rv-next').click()
    } else {
      await page.getByTestId('btn-new-run').click()
      await settings.click()
      await page.keyboard.press('Escape')
      await page.getByTestId('profession-nurse').click()
    }
    const readSave = () => page.evaluate(k => localStorage.getItem(k), key)
    const saved = await readSave()
    expect(saved).not.toBeNull()
    await settings.click()
    await page.getByText('引導式教學').click()
    await page.keyboard.press('e')
    await page.keyboard.press('r')
    await page.keyboard.press('l')
    const active = page.locator('[data-walk-target]')
    await active.click()
    if (story) {
      const dark = page.locator('dialog.walk').getByTestId('rv-log')
      const box = (await dark.boundingBox())!
      await page.mouse.click(box.x+box.width/2, box.y+box.height/2)
      await expect(page.locator('dialog.walk .rv-log')).toHaveCount(0)
    }
    await page.locator('.walk-note').getByText('設定').click()
    await page.getByText('說明式教學').click()
    const select = page.getByLabel('查詢主題')
    const topics = await select.locator('option').allTextContents()
    for (let i = 0; i < topics.length; i++) {
      await expect(page.locator('.tu-panel h3')).toHaveText(topics[i].replace(/^\d+\s*/, ''))
      if (i+1 < topics.length) await page.getByText('下一題 ›').click()
    }
    await page.getByText('‹ 上一題').click()
    await select.selectOption('0')
    await expect(page.locator('.tu-panel h3')).toHaveText('怎麼贏？')
    await close.click()
    if (story) await expect(page.locator('.rv-turn span')).toContainText('2 /')
    else await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
    await page.getByTestId(story ? 'rv-log' : 'btn-loans').click()
    const original = page.getByRole('dialog', { name: story ? '收購紀錄' : '貸款', exact: true })
    await original.getByRole('button', { name: '設定' }).click()
    await page.getByText('引導式教學').click()
    await active.click()
    await page.getByRole('button', { name: '離開教學' }).click()
    await expect(original).toBeVisible()
    await original.getByRole('button', { name: '設定' }).click()
    await page.getByText('說明式教學').click()
    await page.keyboard.press('Escape')
    await expect(original).toBeVisible()
    expect(await readSave()).toEqual(saved)
    check()
  })
}

test('settings pause the last settlement until the player closes the tutorial', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.goto('/')
  await page.getByTestId('btn-scenario-pre-win').click()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500))
  await page.getByTestId('btn-end-turn').click()
  await page.getByRole('button', { name: '設定', exact: true }).click()
  await page.getByText('引導式教學').click()
  await expect(page.locator('.walk')).toBeVisible()
  await page.clock.fastForward(10000)
  await expect(page.locator('.walk')).toBeVisible()
  await expect(page.getByTestId('end-screen')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.clock.fastForward(10000)
  await expect(page.getByTestId('end-screen')).toBeVisible()
})
