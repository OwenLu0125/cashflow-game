import { expect, test, type Page } from '@playwright/test'

test('app root loads without console errors', async ({ page }) => {
  const errors: string[] = []

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text())
    }
  })
  page.on('pageerror', (error) => {
    errors.push(error.message)
  })

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Cashflow Quest' })).toBeVisible()
  await expect(page.getByRole('button', { name: '新手教學' })).toBeVisible()
  await page.waitForLoadState('networkidle')

  expect(errors, errors.join('\n')).toEqual([])
})

for (const viewport of [{ width: 1280, height: 720 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
  test(`desktop table fits ${viewport.width}x${viewport.height} before and during settlement`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.clock.install()
    await page.goto('/')
    await page.getByTestId('btn-scenario-mid').click()
    const board = page.getByTestId('asset-board')
    const strip = board.getByTestId('settlement')
    const endTurn = page.getByTestId('btn-end-turn')
    const footer = page.getByRole('main').locator('footer')

    async function expectTableInViewport() {
      await expect(footer).toBeInViewport({ ratio: 1 })
      await expect(endTurn).toBeInViewport({ ratio: 1 })
      await expect(board).toBeInViewport({ ratio: 1 })
      for (let index = 0; index < 5; index++) {
        await expect(board.getByTestId(`asset-${index}`)).toBeInViewport({ ratio: 1 })
      }
      for (let index = 0; index < 3; index++) {
        await expect(page.getByTestId(`offer-${index}`).locator('.market-card')).toBeInViewport({ ratio: 1 })
      }
      expect(await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      }))).toEqual(viewport)
    }

    await expect(page.getByTestId('hud-economy-bonus')).toBeVisible()
    await expectTableInViewport()
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
    await endTurn.click()
    await expect(strip).toBeInViewport({ ratio: 1 })
    await expect(endTurn).toHaveText('結算中…')
    await expectTableInViewport()

    await page.keyboard.press('Escape')
    await expect(strip).toHaveAttribute('data-final', 'true')
    await expect(strip).toBeInViewport({ ratio: 1 })
    await expectTableInViewport()
  })
}

for (const { name, viewport, mobile } of [
  { name: 'desktop', viewport: { width: 1280, height: 720 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile })

    test('shows the cash shortfall and keeps the card preview available', async ({ page }) => {
      await page.goto('/')
      await page.getByTestId('btn-scenario-start').click()
      const frugal = page.getByTestId('offer-0')
      await expect(frugal.locator('.card-flow')).toHaveClass(/ink-teal/)
      await expect(frugal.locator('.card-flow')).toHaveText('支出 ▼ −80')
      await page.getByTestId('btn-buy-1').click()
      if (mobile) await page.getByTestId('drawer-offer').getByTestId('btn-buy-1').click()

      const offer = page.getByTestId('offer-2')
      const buy = offer.getByTestId('btn-buy-2')
      await expect(offer).toHaveAttribute('data-can-buy', 'false')
      await expect(buy).toBeDisabled()
      await expect(buy).toHaveText('差 $2,000')
      await expect(offer.locator('.unaffordable')).toBeVisible()
      await expect(offer.locator('.unavailable-stamp')).toHaveCount(0)
      await offer.getByRole('button', { name: /查看.*買入預覽/ }).click()
      const preview = mobile ? page.getByTestId('drawer-offer') : offer
      await expect(preview.getByText('買入預覽', { exact: true })).toBeVisible()
      if (mobile) await expect(preview.getByTestId('btn-buy-2')).toBeDisabled()
    })

    test('settles on the five board slots and keeps the main controls visible', async ({ page }) => {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-mid').click()
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      const beforePassive = await page.getByTestId('hud-passive-actual').getAttribute('data-value')
      await endTurn.click()

      const board = page.getByTestId('asset-board')
      const strip = board.getByTestId('settlement')
      const skip = strip.getByTestId('btn-settlement-skip')
      if (mobile) await expect(page.getByTestId('tab-board')).toHaveAttribute('aria-pressed', 'true')
      await expect(strip).toBeInViewport({ ratio: 1 })
      await expect(endTurn).toBeInViewport({ ratio: 1 })
      await expect(endTurn).toBeDisabled()
      await expect(endTurn).toHaveText('結算中…')
      await expect(board.getByTestId('asset-1').locator('.asset-saving')).toHaveText('支出 ▼ −80')
      if (mobile) {
        await expect(board).toBeInViewport({ ratio: 1 })
        await expect(board.getByTestId('asset-4')).toBeInViewport({ ratio: 1 })
      }

      const steps = [200, 170, 145, 123, 0]
      for (const [index, step] of steps.entries()) {
        const slot = board.getByTestId(`asset-${index}`)
        await expect(slot).toBeInViewport({ ratio: 0.98 })
        await expect(slot).toHaveAttribute('data-settling', 'true')
        await expect(slot.getByTestId('settlement-card-cashflow')).toHaveAttribute(
          'data-value', (await slot.getByTestId(`asset-cf-${index}`).getAttribute('data-value'))!,
        )
        if (step) await page.clock.runFor(step + 8)
      }
      if (!mobile) {
        const market = page.getByRole('region', { name: '機會市場' })
        await expect(market.getByTestId('offer-0')).toBeInViewport({ ratio: 1 })
        const marketBounds = (await market.boundingBox())!
        const boardBounds = (await board.boundingBox())!
        expect(marketBounds.y + marketBounds.height).toBeLessThanOrEqual(boardBounds.y)
      }
      await expect(skip).toHaveText('加速 ▶▶')
      await strip.getByText('第 11 月結算').click()
      await expect(skip).toHaveText('跳過')
      await page.clock.runFor(300)
      await expect(page.getByTestId('settlement-flight')).toHaveCount(1)
      await skip.click()
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      await expect(strip.getByTestId('settlement-passive')).toHaveAttribute('data-value', beforePassive!)
      await expect(strip.getByTestId('settlement-passive')).toHaveText('▲ +1,470')
      await expect(strip.getByTestId('settlement-cash')).toHaveText('$3,690')
      if (mobile) {
        await expect(board).toBeInViewport({ ratio: 1 })
        await expect(endTurn).toBeInViewport({ ratio: 1 })
      }
      await skip.click()
      await expect(strip).toHaveCount(0)
      await expect(board.getByTestId('asset-4')).toBeVisible()
    })

    test('settlement hotkeys cannot change game state during playback', async ({ page }) => {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-mid').click()
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      const strip = page.getByTestId('settlement')
      const skip = strip.getByTestId('btn-settlement-skip')
      const turn = page.getByTestId('hud-turn')
      const cash = page.getByTestId('hud-cash')
      const beforeCash = await cash.getAttribute('data-value')
      await page.keyboard.press('e')
      await expect(strip).toHaveAttribute('data-final', 'false')
      await expect(turn).toHaveAttribute('data-value', '11')

      const asset = page.getByTestId('asset-0')
      const assetId = await asset.getAttribute('data-asset-id')
      await asset.focus()
      for (const key of ['ArrowRight', '1', 'b', 'r', 'l']) await page.keyboard.press(key)
      await expect(asset).toHaveAttribute('data-asset-id', assetId!)
      await expect(cash).toHaveAttribute('data-value', beforeCash!)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(skip).toHaveText('加速 ▶▶')

      await page.keyboard.press('e')
      await expect(skip).toHaveText('跳過')
      await expect(turn).toHaveAttribute('data-value', '11')
      await page.keyboard.press('Enter')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(turn).toHaveAttribute('data-value', '12')
      await expect(cash).toHaveAttribute('data-value', '3690')
      for (let press = 0; press < 3; press++) await page.keyboard.press('e')
      await expect(turn).toHaveAttribute('data-value', '12')
      await expect(strip).toHaveAttribute('data-final', 'true')
    })

    if (mobile) {
      test('double-tapping the drawer buys one card and keeps the current month', async ({ page }) => {
        await page.clock.install()
        await page.goto('/')
        await page.getByTestId('btn-scenario-start').tap()
        await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
        const turn = page.getByTestId('hud-turn')
        const before = await turn.getAttribute('data-value')
        const endTurn = page.getByTestId('btn-end-turn')
        const assets = page.locator('[data-testid^="asset-"][data-asset-id]')
        await page.getByTestId('tab-board').tap()
        const assetCount = await assets.count()
        await page.getByTestId('tab-market').tap()
        await page.getByTestId('offer-0').locator('.card-control').tap()
        const drawer = page.getByTestId('drawer-offer')
        const buy = drawer.getByTestId('btn-buy-0')
        await expect(buy).toBeEnabled()
        const { x, y, width, height } = (await buy.boundingBox())!
        const endTurnBox = (await endTurn.boundingBox())!
        expect(y + height).toBeLessThanOrEqual(endTurnBox.y)
        await page.touchscreen.tap(x + width / 2, y + height / 2)
        await page.touchscreen.tap(x + width / 2, y + height / 2)
        await expect(drawer).toHaveCount(0)
        await expect(endTurn).toBeDisabled()
        await page.keyboard.press('e')
        await page.getByTestId('tab-board').tap()
        await expect(assets).toHaveCount(assetCount + 1)
        await expect(turn).toHaveAttribute('data-value', before!)
        await page.clock.runFor(450)
        await expect(endTurn).toBeEnabled()
      })
    } else {
      test('four rapid clicks on end turn advance exactly one month', async ({ page }) => {
        await page.clock.install({ time: 0 })
        await page.clock.setFixedTime(0)
        await page.addInitScript(() => { Math.random = () => 0 })
        await page.goto('/')
        await page.getByTestId('btn-new-run').click()
        await page.getByTestId('profession-rider').click()
        const turn = page.getByTestId('hud-turn')
        const endTurn = page.getByTestId('btn-end-turn')
        const strip = page.getByTestId('settlement')
        const skip = strip.getByTestId('btn-settlement-skip')
        await expect(turn).toHaveAttribute('data-value', '1')
        await expect(endTurn).toBeEnabled()
        await expect(endTurn).toBeInViewport({ ratio: 1 })
        const { x, y, width, height } = (await endTurn.boundingBox())!
        const clickEndTurn = () => page.mouse.click(x + width / 2, y + height / 2)

        await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
        await clickEndTurn()
        await expect(strip).toBeVisible()
        await expect(strip).toHaveAttribute('data-final', 'false')
        await expect(turn).toHaveAttribute('data-value', '1')
        await expect(endTurn).toBeDisabled()
        await expect(endTurn).toBeInViewport({ ratio: 1 })
        await clickEndTurn()
        await expect(skip).toHaveText('跳過')
        await expect(turn).toHaveAttribute('data-value', '1')
        await clickEndTurn()
        await expect(skip).toHaveText('關閉')
        await expect(strip).toHaveAttribute('data-final', 'true')
        await expect(turn).toHaveAttribute('data-value', '2')
        await expect(endTurn).toBeDisabled()
        await clickEndTurn()
        await expect(turn).toHaveAttribute('data-value', '2')
        await page.clock.runFor(3000)
        await expect(strip).toHaveCount(0)
        await expect(turn).toHaveAttribute('data-value', '2')
        await expect(endTurn).toBeEnabled()
      })
    }

    async function startMultiplierSettlement(page: Page) {
      await page.clock.install()
      await page.goto('/')
      await page.getByTestId('btn-scenario-start').click()
      const offer = page.getByTestId('offer-2')
      await expect(offer.getByText('指數基金')).toBeVisible()
      if (mobile) await offer.getByTestId('btn-buy-2').tap()
      else await offer.getByTestId('btn-buy-2').click()
      if (mobile) await page.getByTestId('drawer-offer').getByTestId('btn-buy-2').tap()
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      const expectedProgress = await page.getByTestId('hud-progress').getAttribute('data-value')
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      if (mobile) await endTurn.tap()
      else await endTurn.click()
      return expectedProgress!
    }

    test('plays base, subtotal, multiplier, passive flight, and cash in order', async ({ page }) => {
      const expectedProgress = await startMultiplierSettlement(page)
      const board = page.getByTestId('asset-board')
      const card = board.getByTestId('asset-0')
      const strip = board.getByTestId('settlement')
      const flight = page.getByTestId('settlement-flight')
      const meter = page.getByRole('meter', { name: '基準被動收入覆蓋率' })
      const endTurn = page.getByTestId('btn-end-turn')
      if (mobile) await expect(page.getByTestId('tab-board')).toHaveAttribute('aria-pressed', 'true')

      await expect(card.getByTestId('settlement-card-cashflow')).toHaveText('▲ +140')
      await expect(strip.getByTestId('settlement-mult')).toHaveText('×1')
      await page.clock.runFor(160)
      await expect(card).toHaveClass(/multiplier-hit/)
      await expect(card.getByTestId('settlement-card-subtotal')).toHaveAttribute('data-value', '140')
      await expect(strip.getByTestId('settlement-mult')).toHaveText('×1 → ×1.1')
      await expect(flight).toHaveCount(0)
      // The meter holds its pre-settlement value until the passive income lands.
      await expect(meter).toHaveAttribute('aria-valuenow', expectedProgress)

      await page.clock.runFor(800)
      await expect(flight).toHaveText('▲ +154')
      await expect(flight).toBeInViewport()
      expect(Number(await flight.evaluate((node) => getComputedStyle(node).opacity))).toBeGreaterThan(0)
      await expect(meter).toBeInViewport()
      await expect(meter).toHaveAttribute('aria-valuenow', expectedProgress)
      await expect(strip.getByText('貸款利息')).toBeHidden()
      await expect(endTurn).toBeDisabled()

      await page.clock.runFor(400)
      await expect(flight).toHaveCount(0)
      // The post-settlement value is the same in this scenario.
      await expect(meter).toHaveAttribute('aria-valuenow', expectedProgress)
      await expect(strip.getByText('貸款利息')).toBeHidden()
      await expect(endTurn).toBeDisabled()

      await page.clock.runFor(600)
      await expect(strip.getByText('貸款利息')).toBeVisible()
      await expect(strip.getByTestId('settlement-cash')).toHaveAttribute('data-value', '554')
      await expect(endTurn).toBeDisabled()
      await page.clock.runFor(700)
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(strip.getByTestId('settlement-cash')).toHaveText('$554')
    })

    test('Escape skips through the multiplier, flight, and cash roll-up', async ({ page }) => {
      const expectedProgress = await startMultiplierSettlement(page)
      await page.clock.runFor(160)
      const card = page.getByTestId('asset-0')
      await expect(card).toHaveClass(/multiplier-hit/)
      await page.keyboard.press('Escape')
      const strip = page.getByTestId('settlement')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(strip.getByTestId('settlement-passive')).toHaveText('▲ +154')
      await expect(strip.getByTestId('settlement-cash')).toHaveText('$554')
      await expect(page.getByTestId('hud-progress')).toHaveAttribute('data-value', expectedProgress)
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      await expect(card).not.toHaveClass(/multiplier-hit/)
    })

    test('reduced motion opens final values before the result screen', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.getByTestId('btn-scenario-pre-win').click()
      const passive = await page.getByTestId('hud-passive-actual').getAttribute('data-value')
      await page.getByTestId('btn-end-turn').click()
      const strip = page.getByTestId('settlement')
      await expect(strip).toHaveAttribute('data-final', 'true')
      await expect(strip.getByTestId('settlement-passive')).toHaveAttribute('data-value', passive!)
      await expect(page.getByTestId('hud-progress')).toHaveText('100%')
      await expect(page.getByTestId('settlement-flight')).toHaveCount(0)
      await expect(page.locator('[data-settling="true"]')).toHaveCount(0)
      await strip.getByTestId('btn-settlement-skip').click()
      await expect(page.getByRole('heading', { name: '你已脫離老鼠賽跑' })).toBeVisible()
    })
  })
}
