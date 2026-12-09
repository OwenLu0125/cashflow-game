import { expect, test, type Page } from '@playwright/test'

const closing = { month: '11', cash: '3355', cashText: '$3,355', event: 'E04', offers: ['D2', 'B3', 'M4'] }
const opening = { month: '12', cash: '3690', cashText: '$3,690', event: 'E05', offers: ['H4', 'F1', 'H2'] }

async function loadScenario(page: Page, scenario: 'mid' | 'near-bankrupt') {
  await page.clock.install()
  await page.goto('/')
  await page.getByTestId(`btn-scenario-${scenario}`).click()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
}

async function expectHud(page: Page, values: typeof closing) {
  await expect(page.getByTestId('hud-turn')).toHaveText(values.month)
  const cash = page.getByTestId('hud-cash')
  await expect(cash).toHaveAttribute('data-value', values.cash)
  await expect(cash).toHaveText(values.cashText)
}

async function expectEventAndMarket(page: Page, mobile: boolean, values: typeof closing) {
  if (mobile) await page.getByTestId('tab-event').click()
  await expect(page.getByTestId('event-panel')).toHaveAttribute('data-event-id', values.event)
  if (mobile) await page.getByTestId('tab-market').click()
  for (const [index, card] of values.offers.entries()) {
    await expect(page.getByTestId(`offer-${index}`)).toHaveAttribute('data-card-id', card)
  }
}

for (const { name, viewport, mobile } of [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    test('keeps the closing month through playback and lands passive income at the fill tip', async ({ page }) => {
      await loadScenario(page, 'mid')
      await expectHud(page, closing)
      await expectEventAndMarket(page, mobile, closing)
      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      const flight = page.getByTestId('settlement-flight')

      // Advance until the token mounts, then sample the live final frames of its flight.
      await expect.poll(async () => {
        await page.clock.runFor(32)
        return flight.count()
      }, { intervals: [0] }).toBe(1)
      await expect(flight).toHaveText('▲ +1,470')
      const untilLanding = await flight.evaluate((node) => {
        const animation = node.getAnimations()[0]
        return Number(animation.effect!.getComputedTiming().duration) - Number(animation.currentTime)
      })
      await page.clock.runFor(Math.floor(untilLanding - 24))
      await expect(flight).toBeInViewport()
      const meter = page.getByRole('meter')
      await expect(meter).toHaveAttribute('aria-valuenow', '4650')
      const fill = meter.locator('.meter-fill')
      const tokenBox = (await flight.boundingBox())!
      const fillBox = (await fill.boundingBox())!
      expect(Math.abs(tokenBox.x + tokenBox.width / 2 - (fillBox.x + fillBox.width))).toBeLessThan(2)
      expect(Math.abs(tokenBox.y + tokenBox.height / 2 - (fillBox.y + fillBox.height / 2))).toBeLessThan(2)
      expect(await flight.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeGreaterThan(0)

      await page.clock.runFor(700)
      await expect(strip.getByText('貸款利息')).toBeVisible()
      await expect(strip).toHaveAttribute('data-final', 'false')
      await expectHud(page, closing)
      // Mobile keeps the asset board in view throughout the show.
      if (mobile) await expect(page.getByTestId('tab-board')).toHaveAttribute('aria-pressed', 'true')
      else await expectEventAndMarket(page, false, closing)

      await page.clock.runFor(800)
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expectHud(page, opening)
      await expectEventAndMarket(page, mobile, opening)
    })

    test('switches to the next month when the show is skipped', async ({ page }) => {
      await loadScenario(page, 'mid')
      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      await expect(strip).toHaveAttribute('data-final', 'false')
      await expectHud(page, closing)
      await page.keyboard.press('Escape')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expectHud(page, opening)
      await expectEventAndMarket(page, mobile, opening)
    })

    test('opens the bankrupt result after dismissing the settlement', async ({ page }) => {
      await loadScenario(page, 'near-bankrupt')
      await expect(page.getByTestId('hud-turn')).toHaveText('12')
      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      const end = page.getByTestId('end-screen')
      await expect(strip).toHaveAttribute('data-final', 'false')
      await expect(end).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await strip.getByRole('button', { name: '關閉' }).click()
      await expect(end).toHaveAttribute('data-status', 'bankrupt')
      await expect(end.getByRole('heading', { name: '破產' })).toBeVisible()
    })
  })
}
