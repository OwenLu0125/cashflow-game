import { expect, test } from '@playwright/test'
import {
  assets, badBodyText, center, dismissSettlement, hudNumber, playToEnd, reachPendingChoice,
  startingCash, startGame, watchErrors,
} from './helpers'
import type { Career } from './helpers'

test.use({ actionTimeout: 5_000 })

const layouts = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
] as const

for (const { name, viewport, mobile } of layouts) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    for (const career of Object.keys(startingCash) as Career[]) {
      test(`full game as ${career}`, async ({ page }, testInfo) => {
        test.setTimeout(90_000)
        const checkErrors = watchErrors(page)
        await startGame(page, career)
        const end = await playToEnd(page, mobile, checkErrors)
        const status = await end.getAttribute('data-status')
        expect(status).toMatch(/^(won|timeout|bankrupt)$/)

        const controls = page.getByTestId(/^(btn-end-turn$|offer-|asset-)/)
        await expect(controls).toHaveCount(0)
        for (const key of ['e', 'r', 'l', '1', '2', 'a', 'b', 'Escape', 'ArrowLeft']) {
          await page.keyboard.press(key)
          await expect(end).toBeVisible()
          expect(await end.getAttribute('data-status')).toBe(status)
        }
        await expect(controls).toHaveCount(0)
        await page.screenshot({
          path: testInfo.outputPath(`end-${career}-${name}.png`), fullPage: false, animations: 'disabled',
        })

        await page.getByTestId('btn-play-again').click()
        await expect(end).toHaveCount(0)
        const profession = page.getByTestId(`profession-${career}`)
        const turn = page.getByTestId('hud-turn')
        await expect(profession.or(turn)).toBeVisible()
        if (await profession.isVisible()) await profession.click()
        await expect(turn).toHaveAttribute('data-value', '1')
        await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(startingCash[career]))
        await expect(page.locator('body')).not.toContainText(badBodyText)
        checkErrors()
      })
    }

    test('disables unaffordable offers, rerolls, and end turn during a choice', async ({ page }) => {
      await startGame(page, 'rider', { gameRandom: 0.04 })
      const cash = page.getByTestId('hud-cash')
      await expect(cash).toHaveAttribute('data-value', '1000')
      await expect(page.getByTestId('offer-0')).toHaveAttribute('data-can-buy', 'true')
      for (const index of [1, 2]) {
        await expect(page.getByTestId(`offer-${index}`)).toHaveAttribute('data-can-buy', 'false')
        if (!mobile) await expect(page.getByTestId(`btn-buy-${index}`)).toBeDisabled()
      }

      const reroll = page.getByTestId('btn-reroll')
      for (const [cost, balance] of [[200, 800], [400, 400]]) {
        await expect(reroll).toHaveText(`重抽 $${cost}`)
        await reroll.click()
        await expect(cash).toHaveAttribute('data-value', String(balance))
      }
      await expect(reroll).toHaveText('重抽 $600')
      await expect(reroll).toBeDisabled()

      await reachPendingChoice(page, mobile)
      await expect(page.getByTestId('btn-end-turn')).toBeDisabled()
      const reason = page.getByTestId('end-turn-reason')
      await expect(reason).toBeVisible()
      await expect(reason).toHaveText(/\S/)
    })

    test('reload mid-game preserves the current run', async ({ page }) => {
      const checkErrors = watchErrors(page)
      await startGame(page, 'rider', { gameRandom: 0.04 })
      await reachPendingChoice(page, mobile)
      const turn = page.getByTestId('hud-turn')
      await expect(turn).toHaveAttribute('data-value', '2')
      await page.reload()
      await expect(turn.or(page.getByTestId('btn-new-run'))).toBeVisible()
      checkErrors()

      test.fail(true, 'CQ-012: 重新整理後遊戲進度遺失（UI 無存檔／續玩）')
      await expect(turn).toBeVisible({ timeout: 1000 })
      await expect(turn).toHaveAttribute('data-value', '2')
    })

    test('pressing e eight times during a pending choice keeps the current turn', async ({ page }) => {
      await startGame(page, 'rider', { gameRandom: 0.04 })
      const event = await reachPendingChoice(page, mobile)
      const before = await hudNumber(page, 'turn')
      for (let press = 0; press < 8; press++) await page.keyboard.press('e')
      await expect(event).toHaveAttribute('data-pending', 'true')
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(before))
    })

    if (mobile) {
      test('two quick mobile buy clicks purchase once and keep turn 1', async ({ page }) => {
        await startGame(page, 'nurse')
        await page.getByTestId('tab-board').tap()
        const before = await assets(page).count()
        await page.getByTestId('tab-market').tap()
        await page.getByTestId('offer-0').locator('.card-control').tap()
        const buy = page.getByTestId('btn-buy-0')
        await expect(buy).toBeEnabled()
        const { x, y } = await center(buy)
        await page.mouse.click(x, y)
        await page.mouse.click(x, y)

        await dismissSettlement(page)
        await page.getByTestId('tab-board').tap()
        await expect(assets(page)).toHaveCount(before + 1)
        expect(await hudNumber(page, 'turn')).toBe(1)
      })
    } else {
      test('end-turn clicks during the desktop settlement animation advance only once', async ({ page }) => {
        // This seed leaves months 2–5 free of choices that could mask extra settlements.
        await page.clock.install({ time: 0 })
        await startGame(page, 'rider', { defaultAnimation: true, gameRandom: 0 })
        await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
        await page.clock.runFor(800)
        const { x, y } = await center(page.getByTestId('btn-end-turn'))
        const before = await hudNumber(page, 'turn')
        const strip = page.getByTestId('settlement')
        await page.mouse.click(x, y)
        await expect(strip).toBeVisible()
        await expect(strip).toHaveAttribute('data-final', 'false')
        expect(await hudNumber(page, 'turn')).toBe(before)
        for (let click = 0; click < 3; click++) {
          await page.clock.runFor(150)
          await page.mouse.click(x, y)
        }
        await expect(strip).toHaveAttribute('data-final', 'true')
        expect(await hudNumber(page, 'turn')).toBe(before + 1)
        await dismissSettlement(page)
        expect(await hudNumber(page, 'turn')).toBe(before + 1)
      })

      test('desktop double-click buys one F2 for exactly its down payment', async ({ page }) => {
        await startGame(page, 'nurse')
        const offer = page.getByTestId('offer-0')
        await expect(offer).toHaveAttribute('data-card-id', 'F2')
        await expect(offer).toHaveAttribute('data-can-buy', 'true')
        const downPaymentText = await offer.locator('.card-price span').innerText()
        const downPayment = Number(downPaymentText.match(/頭期\s*\$([\d,]+)/)?.[1].replaceAll(',', ''))
        expect(downPayment).toBeGreaterThan(0)
        const before = await assets(page).count()
        const cash = await hudNumber(page, 'cash')

        await page.getByTestId('btn-buy-0').dblclick()

        await expect(assets(page)).toHaveCount(before + 1)
        await expect(assets(page).and(page.locator('[data-card-id="F2"]'))).toHaveCount(1)
        await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(cash - downPayment))
      })
    }
  })
}
