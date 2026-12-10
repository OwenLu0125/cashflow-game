import { expect, test, type Page } from '@playwright/test'
import {
  midGameFixture, nearBankruptFixture, newGameFixture, oneTurnBeforeWinFixture, type GameState,
} from '../../src/ui/game/engine'
import { assets, center, dismissSettlement, hudNumber, startGame } from './helpers'

const saveKey = 'cashflow-quest:save:v1'

test.use({ actionTimeout: 5_000, reducedMotion: 'no-preference' })

function readSaveJson(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), saveKey)
}

async function readSave(page: Page): Promise<GameState> {
  const json = await readSaveJson(page)
  if (json === null) throw new Error('Expected a saved game')
  return JSON.parse(json)
}

function writeSave(page: Page, json: string) {
  return page.evaluate(({ key, json }) => localStorage.setItem(key, json), { key: saveKey, json })
}

async function snapshotGame(page: Page, mobile: boolean) {
  await expect(page.getByTestId('hud-turn')).toBeVisible()
  const turn = await hudNumber(page, 'turn')
  const cash = await hudNumber(page, 'cash')

  if (mobile) await page.getByTestId('tab-board').click()
  await expect(page.getByTestId('asset-board')).toBeVisible()
  const board = await assets(page).evaluateAll((cards) => cards.map((card) => card.getAttribute('data-asset-id')))

  if (mobile) await page.getByTestId('tab-event').click()
  const eventPanel = page.getByTestId('event-panel')
  await expect(eventPanel).toBeVisible()
  const event = await eventPanel.getAttribute('data-event-id')

  if (mobile) await page.getByTestId('tab-market').click()
  await expect(page.getByTestId('btn-reroll')).toBeVisible()
  const offers = await page.getByTestId(/^offer-(?:empty-)?\d+$/)
    .evaluateAll((slots) => slots.map((slot) => slot.getAttribute('data-card-id')))
  return { turn, cash, board, event, offers }
}

async function buyOpeningOffer(page: Page, mobile: boolean) {
  const offer = page.getByTestId('offer-0')
  await expect(offer).toHaveAttribute('data-can-buy', 'true')
  if (mobile) await offer.locator('.card-control').click()
  await page.getByTestId('btn-buy-0').click()
}

async function settleMonth(page: Page, nextTurn: number) {
  await page.getByTestId('btn-end-turn').click()
  await dismissSettlement(page)
  await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(nextTurn))
}

async function expectCorruptSaveTitle(page: Page) {
  await expect(page.getByTestId('save-corrupt-notice')).toHaveText('存檔無法讀取，請開始新遊戲')
  await expect(page.getByTestId('save-corrupt-notice')).toBeVisible()
  await expect(page.getByTestId('btn-continue')).toHaveCount(0)
  await expect(page.getByTestId('btn-new-run')).toBeVisible()
  await expect(page.getByTestId('btn-new-run')).toBeEnabled()
  await expect(page.getByTestId('hud-turn')).toHaveCount(0)
  await expect(page.locator('body')).toContainText(/\S/)
  await expect(page.locator('body')).not.toContainText('脫離老鼠賽跑')
  await expect.poll(() => readSaveJson(page)).toBeNull()
}

const corruptSaves: { name: string; encode: (save: GameState) => string }[] = [
  { name: 'truncated JSON', encode: (save) => JSON.stringify(save).slice(0, -1) },
  { name: 'string turn', encode: (save) => JSON.stringify({ ...save, turn: String(save.turn) }) },
  { name: 'negative cash', encode: (save) => JSON.stringify({ ...save, cash: -500 }) },
  { name: 'NaN cash serialized as null', encode: (save) => JSON.stringify({ ...save, cash: NaN }) },
  { name: 'schemaVersion 0', encode: (save) => JSON.stringify({ ...save, schemaVersion: 0 }) },
  { name: 'missing schemaVersion', encode: (save) => JSON.stringify({ ...save, schemaVersion: undefined }) },
  { name: 'schemaVersion 2', encode: (save) => JSON.stringify({ ...save, schemaVersion: 2 }) },
  { name: 'array root', encode: (save) => JSON.stringify([save]) },
]

for (const { name, viewport, mobile } of [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
]) {
  test.describe(`save/load on ${name}`, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    test('reload restores the settled game and its loan without rewriting the save', async ({ page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      await buyOpeningOffer(page, mobile)
      await page.getByTestId('btn-loans').click()
      await page.getByTestId('btn-borrow').click()
      await page.getByRole('dialog', { name: '貸款' }).getByRole('button', { name: '關閉' }).click()
      await settleMonth(page, 2)
      const before = await snapshotGame(page, mobile)
      const save = await readSave(page)
      const json = await readSaveJson(page)
      expect(save.loans).toHaveLength(1)
      expect(before.board).toHaveLength(1)
      expect(before).toEqual({
        turn: save.turn, cash: save.cash, board: save.board.map(({ uid }) => uid),
        event: save.event?.eventId, offers: save.market.offers,
      })

      await page.reload()
      expect(await snapshotGame(page, mobile)).toEqual(before)
      expect((await readSave(page)).loans).toEqual(save.loans)
      expect(await readSaveJson(page)).toBe(json)
    })

    test('continue from a fresh tab restores the played game', async ({ context, page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      await buyOpeningOffer(page, mobile)
      await settleMonth(page, 2)
      const before = await snapshotGame(page, mobile)
      const json = await readSaveJson(page)
      expect(before.board).toHaveLength(1)
      expect(json).not.toBeNull()

      const title = await context.newPage()
      await title.goto('/?title')
      await expect(title.getByTestId('btn-continue')).toBeVisible()
      await expect(title.getByTestId('hud-turn')).toHaveCount(0)
      await title.getByTestId('btn-continue').click()
      expect(await snapshotGame(title, mobile)).toEqual(before)
      expect(await readSaveJson(title)).toBe(json)
    })

    for (const { reloads, action } of [
      { reloads: 1, action: 'end month' },
      { reloads: 3, action: 'end month' },
      { reloads: 1, action: 'reroll market' },
    ] as const) {
      test(`${action} produces the same save after ${reloads} ${reloads === 1 ? 'reload' : 'reloads'} as without reloading`, async ({ page, browser, baseURL }) => {
        const peer = await browser.newContext({ baseURL, viewport, hasTouch: mobile, isMobile: mobile })
        try {
          const reloaded = await peer.newPage()
          await Promise.all([startGame(page, 'nurse', { gameRandom: 0 }), startGame(reloaded, 'nurse', { gameRandom: 0 })])
          const initial = await readSave(page)
          expect(await readSave(reloaded)).toEqual(initial)
          for (let attempt = 0; attempt < reloads; attempt++) {
            await reloaded.reload()
            await expect(reloaded.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
            expect(await readSave(reloaded)).toEqual(initial)
          }

          if (action === 'end month') {
            await Promise.all([settleMonth(page, 2), settleMonth(reloaded, 2)])
          } else {
            await Promise.all([page.getByTestId('btn-reroll').click(), reloaded.getByTestId('btn-reroll').click()])
          }
          const expected = await readSave(page)
          if (action === 'end month') {
            expect(expected.turn).toBe(2)
            expect(expected.event).not.toBeNull()
          } else {
            expect(expected.market.rerollsThisTurn).toBe(1)
          }
          expect(expected.rng).not.toEqual(initial.rng)
          expect(await readSave(reloaded)).toEqual(expected)
        } finally {
          await peer.close()
        }
      })
    }

    test('two reloads preserve the purchased asset and cash balance', async ({ page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      await buyOpeningOffer(page, mobile)
      const before = await snapshotGame(page, mobile)
      const json = await readSaveJson(page)
      expect(json).not.toBeNull()
      expect(before.board).toHaveLength(1)
      expect(before.cash).toBeLessThan(3000)

      for (let attempt = 0; attempt < 2; attempt++) {
        await page.reload()
        await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(before.cash))
        if (mobile) await page.getByTestId('tab-board').click()
        await expect(assets(page)).toHaveCount(1)
        await expect(assets(page).first()).toHaveAttribute('data-asset-id', String(before.board[0]))
        expect(await readSaveJson(page)).toBe(json)
      }
    })

    test('reload during settlement opens the committed month without replay', async ({ page }) => {
      await page.clock.install()
      await startGame(page, 'nurse', { defaultAnimation: true })
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      const closingTurn = await hudNumber(page, 'turn')
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      await page.clock.runFor(800)
      const { x, y } = await center(endTurn)
      await page.mouse.click(x, y)
      const settlement = page.getByTestId('settlement')
      await expect(settlement).toBeVisible()
      await expect(settlement).toHaveAttribute('data-final', 'false')
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(closingTurn))
      const committed = await readSave(page)
      const json = await readSaveJson(page)
      expect(committed).toMatchObject({ turn: closingTurn + 1, lastSettledTurn: closingTurn })

      await page.clock.resume()
      await page.reload()
      await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(committed.turn))
      await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(committed.cash))
      await expect(settlement).toHaveCount(0)
      expect(await readSaveJson(page)).toBe(json)
    })

    for (const { name, encode } of corruptSaves) {
      for (const entry of ['same-tab reload with active seed', 'fresh title tab'] as const) {
        test(`rejects ${name} on ${entry}`, async ({ context, page }) => {
          test.fixme(name === 'negative cash', 'waits on engine/save-load: stub deserialize does not validate value ranges')
          await startGame(page, 'nurse', { gameRandom: 0 })
          const valid = await readSave(page)
          expect(await page.evaluate(() => history.state?.cashflowActiveSeed)).toBe(valid.seed)
          await writeSave(page, encode(valid))
          if (entry === 'same-tab reload with active seed') {
            await page.reload()
            await expectCorruptSaveTitle(page)
          } else {
            const title = await context.newPage()
            await title.goto('/?title')
            await expectCorruptSaveTitle(title)
          }
        })
      }
    }

    for (const { outcome, fixture, status } of [
      { outcome: 'won', fixture: oneTurnBeforeWinFixture, status: { kind: 'won' } },
      { outcome: 'bankrupt', fixture: nearBankruptFixture, status: { kind: 'lost', reason: 'bankrupt' } },
    ]) {
      test(`keeps the ${outcome} ending on reload and replaces it when a new run starts`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('cq.animSpeed', 'instant'))
        await page.goto('/')
        await writeSave(page, JSON.stringify(fixture))
        await page.goto('/?title')
        await page.getByTestId('btn-continue').click()
        await page.getByTestId('btn-end-turn').click()
        await dismissSettlement(page)
        const end = page.getByTestId('end-screen')
        await expect(end).toHaveAttribute('data-status', outcome)
        expect((await readSave(page)).status).toMatchObject(status)
        const endedJson = await readSaveJson(page)

        await page.reload()
        await expect(end).toHaveAttribute('data-status', outcome)
        await expect(page.getByTestId('settlement')).toHaveCount(0)
        expect(await readSaveJson(page)).toBe(endedJson)

        await page.getByTestId('btn-play-again').click()
        const career = page.getByTestId('profession-nurse')
        await expect(career).toBeVisible()
        expect(await readSaveJson(page)).toBe(endedJson)
        await career.click()
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
        const replacement = await readSave(page)
        expect(replacement).toMatchObject({ turn: 1, status: { kind: 'playing' }, profession: { id: 'nurse' } })
        expect(replacement.seed).not.toBe(fixture.seed)
      })
    }

    test('all scenarios and the pre-win ending preserve the real save', async ({ context, page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      await buyOpeningOffer(page, mobile)
      const json = await readSaveJson(page)
      expect((await readSave(page)).board).toHaveLength(1)
      const title = await context.newPage()
      for (const [scenario, fixture] of [
        ['start', newGameFixture], ['mid', midGameFixture],
        ['pre-win', oneTurnBeforeWinFixture], ['near-bankrupt', nearBankruptFixture],
      ] as const) {
        await test.step(`play the ${scenario} scenario`, async () => {
          await title.goto('/?title')
          await expect(title.getByTestId('btn-continue')).toBeVisible()
          await title.getByTestId(`btn-scenario-${scenario}`).click()
          await expect(title.getByTestId('hud-turn')).toHaveAttribute('data-value', String(fixture.turn))
          expect(await readSaveJson(title)).toBe(json)
          if (scenario === 'pre-win') {
            await title.getByTestId('btn-end-turn').click()
            await dismissSettlement(title)
            await expect(title.getByTestId('end-screen')).toHaveAttribute('data-status', 'won')
            expect(await readSaveJson(title)).toBe(json)
          }
          await title.goto('/?title')
          await expect(title.getByTestId('btn-continue')).toBeVisible()
          expect(await readSaveJson(title)).toBe(json)
        })
      }
    })

    test.describe('cashflowActiveSeed', () => {
      test('loads the edited save when the active seed matches', async ({ page }) => {
        await startGame(page, 'nurse', { gameRandom: 0 })
        await settleMonth(page, 2)
        const save = await readSave(page)
        expect(await page.evaluate(() => history.state?.cashflowActiveSeed)).toBe(save.seed)
        const edited = { ...save, cash: save.cash + 137 }
        const json = JSON.stringify(edited)
        await writeSave(page, json)

        await page.reload()
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(save.turn))
        await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(edited.cash))
        expect(await readSaveJson(page)).toBe(json)
      })

      test('returns to an empty title if the active save was removed', async ({ page }) => {
        await startGame(page, 'nurse', { gameRandom: 0 })
        const save = await readSave(page)
        expect(await page.evaluate(() => history.state?.cashflowActiveSeed)).toBe(save.seed)
        await page.evaluate((key) => localStorage.removeItem(key), saveKey)

        await page.reload()
        await expect(page.getByTestId('btn-new-run')).toBeVisible()
        await expect(page.getByTestId('btn-continue')).toHaveCount(0)
        await expect(page.getByTestId('hud-turn')).toHaveCount(0)
        expect(await readSaveJson(page)).toBeNull()
      })

      test('offers a different-seed save on the title before loading it', async ({ page }) => {
        await startGame(page, 'nurse', { gameRandom: 0 })
        await settleMonth(page, 2)
        const save = await readSave(page)
        expect(await page.evaluate(() => history.state?.cashflowActiveSeed)).toBe(save.seed)
        const other = { ...save, seed: `${save.seed}-other` }
        const json = JSON.stringify(other)
        await writeSave(page, json)

        await page.reload()
        await expect(page.getByTestId('btn-new-run')).toBeVisible()
        await expect(page.getByTestId('btn-continue')).toBeVisible()
        await expect(page.getByTestId('hud-turn')).toHaveCount(0)
        await page.getByTestId('btn-continue').click()
        await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', String(other.turn))
        await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(other.cash))
        expect(await page.evaluate(() => history.state?.cashflowActiveSeed)).toBe(other.seed)
        expect(await readSaveJson(page)).toBe(json)
      })
    })

    test('an action in a stale tab does not roll back the shared save', async ({ context, page }) => {
      await startGame(page, 'nurse', { gameRandom: 0 })
      const second = await context.newPage()
      await second.goto('/')
      await expect(second.getByTestId('btn-continue')).toBeVisible()
      await second.getByTestId('btn-continue').click()
      await expect(second.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
      await buyOpeningOffer(page, mobile)
      await settleMonth(page, 2)
      await settleMonth(page, 3)
      const latest = await readSave(page)
      expect(latest.turn).toBe(3)
      expect(latest.board).toHaveLength(1)

      await expect(second.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
      await buyOpeningOffer(second, mobile)
      test.fail(true, 'stale second tab overwrites newer save (QA defect candidate, see report)')
      expect((await readSave(second)).turn).toBeGreaterThanOrEqual(latest.turn)
    })
  })
}
