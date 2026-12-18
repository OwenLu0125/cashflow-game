import { expect, test } from '@playwright/test'
import { watchErrors } from './helpers'

const paths = {
  dawn: [0, 0, 0, 1, 0, 0, 1, 0, 0, 0],
  relay: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
  echo: [0, 1, 0, 1, 1, 1, 0, 0, 0, 0],
}

for (const [id, path] of Object.entries(paths)) {
  test(id + ' trailer, 10 scenes, forecast, save and alternate ending', async ({ page }) => {
    const check = watchErrors(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/' + id + '/')
    await page.getByRole('button', { name: /宣傳片/ }).click()
    const video = page.locator('video')
    await expect(video).toBeVisible()
    await expect.poll(() => video.evaluate((v) => v.duration)).toBe(30)
    await expect.poll(() => video.evaluate((v) => v.currentTime)).toBeGreaterThan(0)
    await video.evaluate((v) => {
      v.currentTime = 29
    })
    await expect.poll(() => video.evaluate((v) => v.ended)).toBeTruthy()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '選集' }).click()
    await expect(page.locator('dialog a')).toHaveCount(3)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '開始故事' }).click()
    const pivot = id === 'echo' ? 5 : 6
    for (const [turn, index] of path.entries()) {
      if (turn === pivot) {
        await page.getByRole('button', { name: '快轉試算' }).click()
        const amount = page.locator('.row strong').first()
        const before = await amount.innerText()
        await page.getByRole('slider').press('End')
        await expect(page.locator('output')).toHaveText(/後/)
        if (id === 'relay') await expect(amount).not.toHaveText(before)
        else await expect(page.locator('.row.leading b')).not.toContainText('A ')
        await page.getByText('回去做決定').click()
      }
      if (turn === 3) {
        const balance = await page.locator('.ledger').innerText()
        await page.reload()
        await page.getByText('繼續故事').click()
        expect(await page.locator('.ledger').innerText()).toBe(balance)
        await page.getByText('帳本', { exact: true }).click()
        await expect(page.locator('.entry')).toHaveCount(turn)
        await page.keyboard.press('Escape')
        await page.setViewportSize({ width: 568, height: 320 })
      }
      if (turn === 8) await page.setViewportSize({ width: 1280, height: 720 })
      const action = page.locator('.decisions button').nth(index)
      await expect(action).toBeInViewport({ ratio: 0.99 })
      await action.click()
    }
    await expect(page.locator('.whatif')).toContainText('如果當時')
    await page.getByText('回到那一刻', { exact: false }).click()
    await expect(page.getByRole('button', { name: '快轉試算' })).toBeVisible()
    await page
      .locator('.decisions button')
      .nth(1 - path[pivot])
      .click()
    await page.getByText('上一步').click()
    await page.getByRole('button', { name: '回封面' }).click()
    await page.getByText('從頭開始').click()
    await page.getByText('確定重玩').click()
    await expect(page.locator('.line')).toContainText('01')
    check()
  })
}
