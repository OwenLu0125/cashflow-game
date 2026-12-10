import { expect, test, type Locator, type Page } from '@playwright/test'
import { dispatch, midGameFixture, newGameFixture, settlementBreakdown } from '../../src/ui/game/engine'
import { multiplier } from '../../src/ui/format'

const targets = [
  { width: 1280, height: 720, mobile: false },
  { width: 1280, height: 800, mobile: false },
  { width: 1440, height: 900, mobile: false },
  { width: 390, height: 844, mobile: true },
]

async function expectNoPageScroll(page: Page) {
  expect(await page.evaluate(() => {
    const root = document.documentElement
    return [root.scrollWidth - root.clientWidth, root.scrollHeight - root.clientHeight, scrollX, scrollY]
  })).toEqual([0, 0, 0, 0])
}

async function openScenario(page: Page, scenario: 'start' | 'mid') {
  await page.clock.install()
  await page.goto('/')
  await page.getByTestId(`btn-scenario-${scenario}`).click()
}

async function freezePlaybackClock(page: Page) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
}

async function buyIndexFund(page: Page, mobile: boolean) {
  await page.getByTestId('offer-2').getByTestId('btn-buy-2').click()
  if (mobile) {
    await page.getByTestId('drawer-offer').getByTestId('btn-buy-2').tap()
    await page.getByTestId('tab-board').tap()
  }
}

async function expectDisjoint(first: Locator, second: Locator) {
  const [a, b] = await Promise.all([first.boundingBox(), second.boundingBox()])
  expect(a).not.toBeNull()
  expect(b).not.toBeNull()
  if (!a || !b) throw new Error('Both purchase and sell labels must have bounds')
  expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
    .toBe(true)
}

for (const { width, height, mobile } of targets) {
  test.describe(`${width}×${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile })

    test('keeps the economy preview and main controls in view before and during settlement', async ({ page }) => {
      await openScenario(page, 'mid')
      if (mobile) await page.getByTestId('tab-event').tap()
      const event = page.getByTestId('event-panel')
      const economy = page.getByTestId('hud-economy')
      await expect(economy).toHaveCount(1)
      await expect(economy).toHaveAttribute('data-economy', midGameFixture.cycle.current)
      await expect(economy).toHaveAttribute('data-next', midGameFixture.cycle.next)
      await expect(economy).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.economy-card')).toHaveCount(0)
      if (mobile) {
        await expect(event.getByTestId('hud-economy')).toHaveCount(0)
        await expect(page.locator('.hud').getByTestId('hud-economy')).toHaveText(/→/)
        await page.getByTestId('tab-board').tap()
      } else {
        await expect(event.getByTestId('hud-economy')).toHaveText(/本月\s+\S+\s*→\s*下月\s+\S+/)
        await expect(page.getByTestId('btn-reroll')).toBeInViewport({ ratio: 1 })
      }

      const endTurn = page.getByTestId('btn-end-turn')
      const board = page.getByTestId('asset-board')
      await expect(endTurn).toBeInViewport({ ratio: 1 })
      await expect(board).toBeInViewport({ ratio: 1 })
      await expectNoPageScroll(page)
      await freezePlaybackClock(page)
      await endTurn.click()
      const skip = page.getByTestId('btn-settlement-skip')
      await expect(skip).toBeInViewport({ ratio: 1 })
      await expect(endTurn).toBeDisabled()
      await expect(endTurn).toBeInViewport({ ratio: 1 })
      await expect(page.getByTestId('btn-loans')).toBeInViewport({ ratio: 1 })
      await expect(board.getByTestId('asset-4')).toBeInViewport({ ratio: 1 })
      await expectNoPageScroll(page)

      const slots = settlementBreakdown(midGameFixture).slots
      await expect(board.getByTestId('asset-1').getByTestId('settlement-card-pop')).toHaveCount(0)
      await page.clock.runFor(96)
      await expect(board.getByTestId('asset-0').getByTestId('settlement-card-pop'))
        .toHaveAttribute('data-value', String(slots[0].baseCashflow))
      await page.clock.runFor(128)
      await expect(board.getByTestId('asset-1').getByTestId('settlement-card-pop'))
        .toHaveAttribute('data-value', String(slots[1].baseCashflow))
      await page.clock.runFor(224)
      await expect(board.getByTestId('asset-0').getByTestId('settlement-card-pop')).toHaveCount(0)
      await expect(skip).toBeInViewport({ ratio: 1 })
      await expectNoPageScroll(page)
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('settlement')).toHaveAttribute('data-final', 'true')
      await expect(skip).toBeInViewport({ ratio: 1 })
      await expect(endTurn).toBeInViewport({ ratio: 1 })
      await expectNoPageScroll(page)
    })
  })
}

for (const { width, height, mobile } of [targets[0], targets[3]]) {
  test.describe(mobile ? 'mobile card effects' : 'desktop card effects', () => {
    test.use({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile })

    test('keeps the purchase stamp clear of selling controls and plays the engine card values', async ({ page }) => {
      const purchased = dispatch(newGameFixture, { type: 'BUY_OFFER', turn: newGameFixture.turn, offerIndex: 2 })
      expect(purchased.error).toBeUndefined()
      const [slot] = settlementBreakdown(purchased.state).slots
      const [step] = slot.multiplierSteps
      await openScenario(page, 'start')
      await buyIndexFund(page, mobile)
      const card = page.getByTestId('asset-0')
      await expect(card).toHaveAttribute('data-card-id', step.sourceCardId)
      const purchase = card.locator('.purchased-stamp')
      const sell = card.getByTestId('btn-sell-0')
      const reason = card.getByText('購入當月不可賣', { exact: true })
      for (const time of [380, 435, 485, 620]) {
        await purchase.evaluate((element, time) => {
          const animation = element.getAnimations()[0]
          animation.pause()
          animation.currentTime = time
        }, time)
        await expectDisjoint(purchase, sell)
        await expectDisjoint(purchase, reason)
      }

      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      await freezePlaybackClock(page)
      if (mobile) await endTurn.tap()
      else await endTurn.click()
      await page.clock.runFor(112)

      const pop = card.getByTestId('settlement-card-pop')
      const stamp = card.getByTestId('settlement-multiplier-stamp')
      const strip = page.getByTestId('settlement')
      await expect(pop).toHaveText('+140')
      await expect(pop).toHaveAttribute('data-value', String(slot.baseCashflow))
      expect(await pop.evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0)
      await expect(stamp).toBeInViewport({ ratio: 1 })
      await expect(stamp).toHaveText(multiplier(step.multAfter))
      await expect(stamp).toHaveAttribute('data-value', String(step.multAfter))
      await expect(strip.getByTestId('settlement-mult')).toHaveText(`${multiplier(step.multBefore)} → ${multiplier(step.multAfter)}`)
      await expectNoPageScroll(page)

      await page.keyboard.press('Escape')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(pop).toHaveCount(0)
      await expect(stamp).toHaveCount(0)
      await expectNoPageScroll(page)
    })

    test('shows the final settlement immediately with reduced motion', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await openScenario(page, 'start')
      await buyIndexFund(page, mobile)
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      await freezePlaybackClock(page)
      await endTurn.click()
      const strip = page.getByTestId('settlement')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(strip.getByTestId('settlement-passive')).toHaveText('▲ +154')
      await expect(page.getByTestId('settlement-card-pop')).toHaveCount(0)
      await expect(page.getByTestId('settlement-multiplier-stamp')).toHaveCount(0)
      await expectNoPageScroll(page)
    })
  })
}
