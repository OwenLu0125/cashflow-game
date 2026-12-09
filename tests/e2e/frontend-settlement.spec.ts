import { expect, test, type Locator, type Page } from '@playwright/test'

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

function fillRect(fill: Locator) {
  // A zero-width fill still has a position and height.
  return fill.evaluate((node) => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return { x, y, width, height }
  })
}

async function expectFlightAtFillTip(page: Page, passive: string, progress: string, label: string, widthBefore: number) {
  const flight = page.getByTestId('settlement-flight')
  const meter = page.getByRole('meter')
  const fill = meter.locator('.meter-fill')
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return flight.count()
  }, { intervals: [0] }).toBe(1)
  await expect(flight).toHaveText(passive)
  expect((await fillRect(fill)).width).toBeCloseTo(widthBefore)

  // Sample the final hold while the token is still visible and the fill is pinned.
  const untilLanding = await flight.evaluate((node) => {
    const animation = node.getAnimations()[0]
    return Number(animation.effect!.getComputedTiming().duration) - Number(animation.currentTime)
  })
  await page.clock.runFor(Math.floor(untilLanding - 24))
  await expect(flight).toBeInViewport()
  await expect(meter).toHaveAttribute('aria-valuenow', progress)
  await expect(page.getByTestId('hud-progress')).toHaveText(label)
  const tokenBox = (await flight.boundingBox())!
  const fillBox = await fillRect(fill)
  expect(fillBox.width).toBeCloseTo(widthBefore)
  expect(Math.abs(tokenBox.x + tokenBox.width / 2 - (fillBox.x + fillBox.width))).toBeLessThan(2)
  expect(Math.abs(tokenBox.y + tokenBox.height / 2 - (fillBox.y + fillBox.height / 2))).toBeLessThan(2)
  expect(await flight.evaluate((node) => Number(getComputedStyle(node).opacity))).toBeGreaterThan(0)
}

async function buyIndexFund(page: Page, mobile: boolean) {
  const offer = page.getByTestId('offer-2')
  await expect(offer.getByText('指數基金')).toBeVisible()
  await offer.getByTestId('btn-buy-2').click()
  if (mobile) await page.getByTestId('drawer-offer').getByTestId('btn-buy-2').click()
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
      const fill = page.getByRole('meter').locator('.meter-fill')
      const widthBefore = (await fill.boundingBox())!.width
      expect(widthBefore).toBeGreaterThan(0)
      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      await expectFlightAtFillTip(page, '▲ +1,470', '4650', '46.5%', widthBefore)

      await page.clock.runFor(700)
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      expect((await fill.boundingBox())!.width).toBeCloseTo(widthBefore)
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

    test('holds the purchased index fund coverage through settlement', async ({ page }) => {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-start').click()
      const meter = page.getByRole('meter')
      const fill = meter.locator('.meter-fill')

      await buyIndexFund(page, mobile)
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      await expect(meter).toHaveAttribute('aria-valuenow', '590')
      await expect(page.getByTestId('hud-progress')).toHaveText('5.9%')
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      const widthBefore = (await fillRect(fill)).width
      expect(widthBefore).toBeGreaterThan(0)
      await endTurn.click()

      await expect(meter).toHaveAttribute('aria-valuenow', '590')
      expect((await fillRect(fill)).width).toBeCloseTo(widthBefore)
      await expectFlightAtFillTip(page, '▲ +154', '590', '5.9%', widthBefore)
      await page.clock.runFor(48)
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      await expect(meter).toHaveAttribute('aria-valuenow', '590')
      await expect(page.getByTestId('hud-progress')).toHaveText('5.9%')
      expect((await fillRect(fill)).width).toBeCloseTo(widthBefore)
    })

    test('updates coverage after the income lands when settlement adds loan interest', async ({ page }) => {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-start').click()
      await buyIndexFund(page, mobile)

      const endTurn = page.getByTestId('btn-end-turn')
      const strip = page.getByTestId('settlement')
      const event = page.getByTestId('event-panel')
      for (const month of ['2', '3']) {
        await endTurn.click()
        await page.keyboard.press('Escape')
        await expect(strip).toHaveAttribute('data-final', 'true')
        await strip.getByRole('button', { name: '關閉', exact: true }).click()
        await expect(strip).toHaveCount(0)
        await expect(page.getByTestId('hud-turn')).toHaveText(month)
        if (mobile) await page.getByTestId('tab-event').click()
        await expect(event).toHaveAttribute('data-pending', 'true')
        await page.getByTestId('btn-event-B').click()
        await expect(event).toHaveAttribute('data-pending', 'false')
      }
      // Moving house and rerolling twice leaves a shortfall covered by an emergency loan.
      if (mobile) await page.getByTestId('tab-market').click()
      const reroll = page.getByTestId('btn-reroll')
      await reroll.click()
      await reroll.click()
      const meter = page.getByRole('meter')
      const fill = meter.locator('.meter-fill')
      const label = page.getByTestId('hud-progress')
      await expect(label).toHaveText('5.9%')
      // Skipping starts an end-turn cooldown that needs a running clock to expire.
      await expect(endTurn).toBeEnabled()
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      const widthBefore = (await fillRect(fill)).width
      await endTurn.click()

      await expectFlightAtFillTip(page, '▲ +154', '590', '5.9%', widthBefore)
      await page.clock.runFor(48)
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      await expect(meter).toHaveAttribute('aria-valuenow', '570')
      await page.clock.runFor(620)
      await expect(label).toHaveText('5.7%')
      await expect.poll(async () => (await fillRect(fill)).width).toBeLessThan(widthBefore)
    })

    test('lands at the inner left edge of an empty fill', async ({ page }) => {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-start').click()
      const meter = page.getByRole('meter')
      const fill = meter.locator('.meter-fill')
      const before = await fillRect(fill)
      expect(before.width).toBe(0)
      expect(before.x).toBeCloseTo(await meter.evaluate((node) => node.getBoundingClientRect().left + node.clientLeft))
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      await page.getByTestId('btn-end-turn').click()
      await expectFlightAtFillTip(page, '0', '0', '0%', before.width)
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
