import { expect, test, type Page } from '@playwright/test'
import { nearBankruptFixture, newGameFixture, oneTurnBeforeWinFixture, serialize, type GameState } from '../../src/ui/game/engine'
import { SAVE_KEY } from '../../src/ui/game/saveStorage'
import { assets, center, dismissSettlement, hudNumber, startGame, watchErrors } from './helpers'

test.use({ actionTimeout: 5_000, reducedMotion: 'no-preference' })

async function savedJson(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), SAVE_KEY)
}

async function savedGame(page: Page): Promise<GameState> {
  const json = await savedJson(page)
  if (json === null) throw new Error('Expected a saved game')
  const { data } = JSON.parse(json) as { rev: number; data: string }
  return JSON.parse(data)
}

for (const { name, viewport, mobile } of [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
]) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    test('stale tab actions preserve the shared save until reload', async ({ context, page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      const stale = await context.newPage()
      const staleId = (name: string) => stale.getByTestId(name)
      await stale.goto('/')
      await staleId('btn-continue').click()
      await expect(staleId('hud-turn')).toHaveAttribute('data-value', '1')

      for (const month of [2, 3]) {
        await page.getByTestId('btn-end-turn').click()
        await dismissSettlement(page)
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(month))
      }
      const latest = await savedGame(page)
      const latestJson = await savedJson(page)
      expect(latest.turn).toBe(3)

      const notice = staleId('save-conflict-notice')
      await expect(notice).toBeVisible()
      await expect(notice).toHaveText('另一個分頁有較新的進度，請重新載入')
      await expect(staleId('hud-turn')).toHaveAttribute('data-value', '1')
      await expect(staleId('offer-0')).toHaveAttribute('data-can-buy', 'true')
      if (mobile) await staleId('offer-0').locator('.card-control').click()
      await staleId('btn-buy-0').click()
      if (mobile) await staleId('tab-board').click()
      await expect(assets(stale)).toHaveCount(1)
      expect(await savedJson(stale)).toBe(latestJson)
      await expect(notice).toBeVisible()

      await staleId('btn-save-conflict-reload').click()
      await expect(staleId('hud-turn')).toHaveAttribute('data-value', '3')
      await expect(staleId('hud-cash')).toHaveAttribute('data-value', String(latest.cash))
      await expect(notice).toHaveCount(0)
      expect(await savedJson(stale)).toBe(latestJson)
    })

    test('an earlier new-game confirmation cannot overwrite a newer save', async ({ context, page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      const stale = await context.newPage()
      // Exercise the write guard independently of the storage event.
      await stale.addInitScript((key) => {
        window.addEventListener('storage', (event) => {
          if (event.key === key) event.stopImmediatePropagation()
        })
      }, SAVE_KEY)
      const staleId = (name: string) => stale.getByTestId(name)
      await stale.goto('/')
      await staleId('btn-new-run').click()
      await staleId('confirm-new-game').getByRole('button', { name: '確定' }).click()

      await page.getByTestId('btn-end-turn').click()
      await dismissSettlement(page)
      const latestJson = await savedJson(page)
      expect((await savedGame(page)).turn).toBe(2)

      await expect(staleId('save-conflict-notice')).toHaveCount(0)
      await staleId('profession-rider').click()
      await expect(staleId('save-conflict-notice')).toBeVisible()
      await expect(staleId('profession-rider')).toBeVisible()
      expect(await savedJson(stale)).toBe(latestJson)

      await staleId('btn-save-conflict-reload').click()
      await expect(staleId('btn-continue')).toHaveText('繼續上一局')
      await expect(staleId('save-conflict-notice')).toHaveCount(0)
      await staleId('btn-continue').click()
      await expect(staleId('hud-turn')).toHaveAttribute('data-value', '2')
      expect(await savedJson(stale)).toBe(latestJson)
    })

    test('continue from a fresh title restores month, cash and purchased assets', async ({ page }) => {
      const id = (name: string) => page.getByTestId(name)
      await startGame(page, 'nurse', { gameRandom: 0 })
      if (mobile) await id('offer-0').locator('.card-control').click()
      await id('btn-buy-0').click()
      await id('btn-end-turn').click()
      await dismissSettlement(page)
      if (mobile) await id('tab-board').click()
      await expect(assets(page)).toHaveCount(1)
      const board = await assets(page).evaluateAll((cards) => cards.map((card) => card.getAttribute('data-asset-id')))
      const cash = await hudNumber(page, 'cash')
      const previousSave = await savedJson(page)

      await page.goto('/?title')
      await expect(id('btn-continue')).toHaveText('繼續上一局')
      const confirmation = id('confirm-new-game')
      await id('btn-new-run').click()
      await expect(confirmation).toBeVisible()
      await expect(confirmation).toContainText('開始新局會覆蓋上一局進度')
      await confirmation.getByRole('button', { name: '取消' }).click()
      await expect(confirmation).toBeHidden()
      await id('btn-new-run').click()
      await confirmation.getByRole('button', { name: '確定' }).click()
      await id('btn-back').click()
      expect(await savedJson(page)).toBe(previousSave)

      await id('btn-continue').click()
      await expect(id('hud-turn')).toHaveAttribute('data-value', '2')
      await expect(id('hud-cash')).toHaveAttribute('data-value', String(cash))
      if (mobile) await id('tab-board').click()
      expect(await assets(page).evaluateAll((cards) => cards.map((card) => card.getAttribute('data-asset-id')))).toEqual(board)

      await page.goto('/')
      await id('btn-new-run').click()
      await confirmation.getByRole('button', { name: '確定' }).click()
      await id('profession-rider').click()
      await expect(id('hud-turn')).toHaveAttribute('data-value', '1')
      expect(await savedGame(page)).toMatchObject({ turn: 1, profession: { id: 'rider' }, board: [] })
      await page.reload()
      await expect(id('hud-turn')).toHaveAttribute('data-value', '1')
      await expect(id('hud-cash')).toHaveAttribute('data-value', '1000')
    })

    test('reload during the settlement show resumes the committed month without replay', async ({ page }) => {
      await page.clock.install()
      await startGame(page, 'nurse', { defaultAnimation: true })
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      await page.clock.runFor(800)
      const { x, y } = await center(page.getByTestId('btn-end-turn'))
      await page.mouse.click(x, y)
      await expect(page.getByTestId('settlement')).toHaveAttribute('data-final', 'false')
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
      const committed = await savedGame(page)
      expect(committed).toMatchObject({ turn: 2, lastSettledTurn: 1 })

      await page.clock.resume()
      await page.reload()
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '2')
      await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(committed.cash))
      await expect(page.getByTestId('settlement')).toHaveCount(0)
      expect(await savedGame(page)).toEqual(committed)
    })

    test('repeating settlement from the same save reproduces event, market and E10 payout', async ({ page }) => {
      // This seed draws E10 in month two and pays out in month three.
      await startGame(page, 'nurse', { gameRandom: 0.82 })
      await page.getByTestId('btn-end-turn').click()
      await dismissSettlement(page)
      expect((await savedGame(page)).event?.eventId).toBe('E10')
      if (mobile) await page.getByTestId('tab-event').click()
      await page.getByTestId('btn-event-A').click()
      await page.getByTestId('btn-end-turn').click()
      await dismissSettlement(page)
      const before = await savedGame(page)
      expect(before).toMatchObject({ turn: 3, pendingPayouts: [{ dueTurn: 3 }] })

      await page.getByTestId('btn-end-turn').click()
      const after = await savedGame(page)
      expect(after).toMatchObject({ turn: 4, lastSettlement: { payout: 500 }, event: { eventId: 'E05' } })
      expect(after.market.offers).toEqual(['D2', 'D3', 'D2'])

      await page.evaluate(({ key, json }) => localStorage.setItem(key, json), { key: SAVE_KEY, json: serialize(before) })
      await page.reload()
      await page.getByTestId('btn-end-turn').click()
      expect(await savedGame(page)).toEqual(after)
    })

    test('discards corrupt data and offers a dismissible notice on a usable title', async ({ page }) => {
      const checkErrors = watchErrors(page)
      await startGame(page, 'nurse')
      const save = await savedGame(page)
      await page.evaluate(({ key, json }) => localStorage.setItem(key, json), {
        key: SAVE_KEY, json: JSON.stringify({ ...save, schemaVersion: save.schemaVersion + 1 }),
      })
      await page.reload()

      const notice = page.getByTestId('save-corrupt-notice')
      await expect(notice).toBeVisible()
      await expect(notice).toHaveText('存檔無法讀取，請開始新遊戲')
      await expect(page.getByRole('heading', { name: 'Cashflow Quest' })).toBeVisible()
      await expect(page.getByTestId('hud-turn')).toHaveCount(0)
      await expect(page.getByTestId('btn-continue')).toHaveCount(0)
      await expect(page.getByTestId('btn-new-run')).toBeEnabled()
      await expect.poll(() => savedJson(page)).toBeNull()
      await page.getByRole('button', { name: '關閉存檔通知' }).click()
      await expect(notice).toHaveCount(0)
      await page.getByTestId('btn-new-run').click()
      await page.getByTestId('profession-nurse').click()
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
      checkErrors()
    })

    test('scenario endings preserve the real save', async ({ page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      await page.getByTestId('btn-reroll').click()
      const realSave = await savedJson(page)
      expect(realSave).not.toBeNull()
      await page.goto('/?title')
      await page.getByTestId('btn-scenario-pre-win').click()
      await page.getByTestId('btn-end-turn').click()
      await dismissSettlement(page)
      await expect(page.getByTestId('end-screen')).toHaveAttribute('data-status', 'won')
      expect(await savedJson(page)).toBe(realSave)
      await page.getByTestId('btn-play-again').click()
      await expect(page.getByTestId('profession-nurse')).toBeVisible()
      expect(await savedJson(page)).toBe(realSave)
    })

    for (const { outcome, before } of [
      { outcome: 'won', before: oneTurnBeforeWinFixture },
      { outcome: 'bankrupt', before: nearBankruptFixture },
      { outcome: 'timeout', before: { ...newGameFixture, maxTurns: 1 } },
    ]) {
      test(`preserves the ${outcome} ending and continues directly to its receipt`, async ({ page }) => {
        const checkErrors = watchErrors(page)
        const end = page.getByTestId('end-screen')
        const resume = page.getByTestId('btn-continue')
        await page.addInitScript(() => localStorage.setItem('cq.animSpeed', 'instant'))
        await page.goto('/')
        await page.evaluate(({ key, json }) => localStorage.setItem(key, json), { key: SAVE_KEY, json: serialize(before) })
        await page.reload()
        await resume.click()
        await page.getByTestId('btn-end-turn').click()
        await expect(page.getByTestId('settlement')).toBeVisible()
        expect(await savedGame(page)).toMatchObject({ phase: 'ended', lastSettledTurn: before.turn })
        const finalSave = await savedJson(page)
        await dismissSettlement(page)
        await expect(end).toHaveAttribute('data-status', outcome)
        const receipt = await end.locator('dl').innerText()

        await page.reload()
        await expect(end).toHaveAttribute('data-status', outcome)
        await expect(end.locator('dl')).toHaveText(receipt, { useInnerText: true })
        await expect(page.getByTestId('settlement')).toHaveCount(0)
        expect(await savedJson(page)).toBe(finalSave)

        await page.getByTestId('btn-title').click()
        await expect(resume).toBeVisible()
        expect(await savedJson(page)).toBe(finalSave)
        await page.reload()
        await resume.click()
        await expect(end).toHaveAttribute('data-status', outcome)
        await expect(end.locator('dl')).toHaveText(receipt, { useInnerText: true })
        await expect(page.getByTestId('settlement')).toHaveCount(0)
        expect(await savedJson(page)).toBe(finalSave)

        await page.getByTestId('btn-play-again').click()
        const profession = page.getByTestId('profession-nurse')
        await expect(profession).toBeVisible()
        expect(await savedJson(page)).toBe(finalSave)
        await profession.click()
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
        expect(await savedGame(page)).toMatchObject({ turn: 1, status: { kind: 'playing' }, lastSettlement: null })
        checkErrors()
      })
    }

    test('can start and settle a month with storage blocked', async ({ page }) => {
      const checkErrors = watchErrors(page)
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() { throw new DOMException('Storage unavailable', 'SecurityError') },
        })
      })
      await startGame(page, 'nurse', { defaultAnimation: true })
      await page.getByTestId('btn-end-turn').click()
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '2')
      checkErrors()
    })
  })
}
