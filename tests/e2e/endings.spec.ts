import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { assets, badBodyText, startGame, watchErrors } from './helpers'

test.use({ actionTimeout: 5_000 })

const layouts = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
] as const

async function dismissSettlement(page: Page, maxClicks: number) {
  const strip = page.getByTestId('settlement')
  const skip = strip.getByTestId('btn-settlement-skip')
  for (let click = 0; click < maxClicks && await skip.isVisible(); click++) {
    await skip.click()
  }
  await expect(strip).toHaveCount(0)
}

async function expectEndingToIgnoreHotkeys(page: Page, status: 'won' | 'bankrupt') {
  const end = page.getByTestId('end-screen')
  const controls = page.getByTestId(/^(btn-end-turn$|offer-)/).or(assets(page))
  await expect(end).toBeVisible()
  await expect(end).toHaveAttribute('data-status', status)
  await expect(controls).toHaveCount(0)
  for (const key of ['e', 'r', 'l', '1', 'a', 'b', 'Escape']) {
    await page.keyboard.press(key)
    await expect(end).toBeVisible()
    await expect(end).toHaveAttribute('data-status', status)
  }
  await expect(controls).toHaveCount(0)
}

async function waitForEndTurn(page: Page) {
  const endTurn = page.getByTestId('btn-end-turn')
  // Closing a sheet starts a 450 ms cooldown before the month can end.
  await expect.poll(() => endTurn.isEnabled(), { intervals: [50] }).toBe(true)
}

async function buyMostExpensiveOffer(page: Page, mobile: boolean) {
  const offers = await page.locator('[data-testid^="offer-"][data-can-buy="true"]').all()
  let best: { offer: Locator; downPayment: number } | undefined
  for (const offer of offers) {
    const price = await offer.locator('.card-price').innerText()
    const match = price.match(/頭期\s*\$([\d,]+)/)
    if (!match) throw new Error(`Missing down payment in offer price: ${price}`)
    const downPayment = Number(match[1].replaceAll(',', ''))
    if (!best || downPayment > best.downPayment) best = { offer, downPayment }
  }
  if (!best) return false

  const offerId = await best.offer.getAttribute('data-testid')
  if (!offerId) throw new Error('Affordable offer is missing its test ID')
  if (mobile) await best.offer.locator('.card-control').tap()
  await page.getByTestId(offerId.replace('offer-', 'btn-buy-')).last().click()
  return true
}

async function playLeveragedMonth(page: Page, mobile: boolean) {
  if (mobile) await page.getByTestId('tab-event').tap()
  const event = page.getByTestId('event-panel')
  if (await event.getAttribute('data-pending') === 'true') {
    const optionA = page.getByTestId('btn-event-A')
    const choice = await optionA.isEnabled() ? optionA : page.getByTestId('btn-event-B')
    await choice.click()
    await expect(event).toHaveAttribute('data-pending', 'false')
  }

  await page.getByTestId('btn-loans').click()
  const borrow = page.getByTestId('btn-borrow')
  for (let click = 0; click < 40 && await borrow.isEnabled(); click++) {
    await borrow.click()
  }
  await expect(borrow).toBeDisabled()
  await page.getByRole('button', { name: '關閉' }).click()
  await waitForEndTurn(page)

  if (mobile) await page.getByTestId('tab-market').tap()
  for (let purchase = 0; purchase < 3; purchase++) {
    if (!await buyMostExpensiveOffer(page, mobile)) break
  }
  await waitForEndTurn(page)
  await page.getByTestId('btn-end-turn').click()
  await expect(page.getByTestId('settlement')).toBeVisible()
  await dismissSettlement(page, 4)
}

for (const { name, viewport, mobile } of layouts) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    test('shows the win ending after dismissing the month 19 settlement', async ({ page }) => {
      const checkErrors = watchErrors(page)
      await page.addInitScript(() => localStorage.setItem('cq.animSpeed', 'instant'))
      await page.goto('/')
      await page.getByTestId('btn-scenario-pre-win').click()
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '19')

      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      const end = page.getByTestId('end-screen')
      await expect(strip).toBeVisible()
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(end).toHaveCount(0)
      await dismissSettlement(page, 3)

      await expect(end.getByRole('heading', { name: '你已脫離老鼠賽跑' })).toBeVisible()
      await expectEndingToIgnoreHotkeys(page, 'won')
      await expect(end.getByTestId('btn-play-again')).toBeVisible()
      await expect(end.getByTestId('btn-title')).toBeVisible()
      await expect(page.locator('body')).not.toContainText(badBodyText)
      checkErrors()
    })

    test('shows the bankruptcy ending after four leveraged months as a rider', async ({ page }) => {
      test.setTimeout(90_000)
      const checkErrors = watchErrors(page)
      // Fixed time and randomness give the rider seed ui-0-0, which goes bankrupt at month 4.
      // Follow the engine's leveragedMonth policy: borrow the maximum, then buy the most expensive affordable offers.
      await startGame(page, 'rider', { gameRandom: 0 })
      const end = page.getByTestId('end-screen')
      let monthsPlayed = 0
      while (monthsPlayed < 12 && !await end.isVisible()) {
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(monthsPlayed + 1))
        await playLeveragedMonth(page, mobile)
        monthsPlayed++
      }

      await expect(end.getByRole('heading', { name: '破產', exact: true })).toBeVisible()
      await expect(end).toContainText('結算後現金不足')
      expect(monthsPlayed).toBe(4)
      await expectEndingToIgnoreHotkeys(page, 'bankrupt')
      checkErrors()
    })

    if (mobile) {
      test('moves and sells an asset, then borrows and repays a personal loan', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('cq.animSpeed', 'instant'))
        await page.goto('/')
        await page.getByTestId('btn-scenario-mid').tap()
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '11')
        await page.getByTestId('tab-board').tap()
        const cash = page.getByTestId('hud-cash')
        await expect(cash).toHaveAttribute('data-value', '3355')
        await expect(assets(page)).toHaveCount(5)
        for (const [index, id] of ['A1', 'A2', 'A4', 'A5', 'A7'].entries()) {
          await expect(page.getByTestId(`asset-${index}`)).toHaveAttribute('data-asset-id', id)
        }

        await page.getByTestId('btn-move-right-0').tap()
        await expect(page.getByTestId('asset-0')).toHaveAttribute('data-asset-id', 'A2')
        await expect(page.getByTestId('asset-1')).toHaveAttribute('data-asset-id', 'A1')

        await page.getByTestId('btn-sell-0').tap()
        await expect(assets(page)).toHaveCount(4)
        await expect(assets(page).and(page.locator('[data-asset-id="A2"]'))).toHaveCount(0)
        await expect(cash).toHaveAttribute('data-value', '3685')

        await page.getByTestId('btn-loans').tap()
        const loans = page.getByRole('dialog', { name: '貸款' })
        const repay = page.locator('[data-testid^="btn-repay-"]:not([data-testid^="btn-repay-all-"])')
        const repayAll = page.getByTestId(/^btn-repay-all-/)
        await expect(loans.getByRole('heading', { name: '停車位貸款' })).toBeVisible()
        await expect(loans.locator('.loan-list article')).toHaveCount(1)
        await expect(repay).toHaveCount(0)
        await expect(repayAll).toHaveCount(0)

        await page.getByTestId('btn-borrow').tap()
        await expect(cash).toHaveAttribute('data-value', '4685')
        await expect(repay).toHaveText('還 1,000')
        await expect(repayAll).toBeVisible()
        await repay.tap()
        await expect(cash).toHaveAttribute('data-value', '3685')
        await expect(repay).toHaveCount(0)
        await expect(repayAll).toHaveCount(0)
      })
    }
  })
}
