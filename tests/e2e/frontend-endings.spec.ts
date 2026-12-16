import { expect, test, type Locator, type Page } from '@playwright/test'

const layouts = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, mobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, mobile: true },
]

// GAME_DESIGN §10.3. Keep the expected copy independent of the UI's lookup table.
const archetypeCopy = {
  blank: { name: '月光族', won: null },
  leverage: { name: '借據纏身', won: '借錢衝很快，這次真的衝出去了！' },
  compound: { name: '複利雪球', won: '倍率疊好疊滿，雪球自己滾出門！' },
  frugal: { name: '省錢達人', won: '每一元都省在刀口上，漂亮！' },
  landlord: { name: '槓桿房東', won: '用銀行的錢買房租，房東就是你！' },
  business: { name: '夜市攤主', won: '一攤接一攤，整條街都是你的！' },
  mixed: { name: '雜燴拼盤', won: '東買西買，居然也拼出一條路！' },
}

async function openScenario(page: Page, scenario: 'start' | 'pre-win' | 'near-bankrupt') {
  await page.goto('/')
  await page.getByTestId(`btn-scenario-${scenario}`).click()
}

async function buyIndexFund(page: Page, mobile: boolean) {
  const offer = page.getByTestId('offer-2')
  await expect(offer.getByText('指數基金', { exact: true })).toBeVisible()
  await offer.getByTestId('btn-buy-2').click()
  if (mobile) {
    await page.getByTestId('drawer-offer').getByTestId('btn-buy-2').tap()
    await page.getByTestId('tab-board').tap()
  }
}

async function settleAndDismiss(page: Page) {
  const endTurn = page.getByTestId('btn-end-turn')
  const settlement = page.getByTestId('settlement')
  await expect(endTurn).toBeEnabled()
  await endTurn.click()
  await expect(settlement).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(settlement).toHaveAttribute('data-final', 'true')
  await settlement.getByRole('button', { name: '關閉', exact: true }).click()
  await expect(settlement).toHaveCount(0)
}

async function expectArchetype(ending: Locator) {
  const stamp = ending.getByTestId('ending-archetype')
  await expect(stamp).toBeVisible()
  await expect(stamp).toHaveCSS('opacity', '1')
  const id = await stamp.getAttribute('data-archetype')
  if (!id || !Object.hasOwn(archetypeCopy, id)) throw new Error(`Unexpected ending archetype: ${id}`)
  const copy = archetypeCopy[id as keyof typeof archetypeCopy]
  await expect(stamp).toHaveText(copy.name)
  return copy
}

async function bounds(locator: Locator) {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  if (!box) throw new Error(`${locator} has no bounding box`)
  return box
}

function expectDisjoint(a: Awaited<ReturnType<typeof bounds>>, b: Awaited<ReturnType<typeof bounds>>) {
  expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
    .toBe(true)
}

for (const { name, viewport, mobile } of layouts) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: mobile, isMobile: mobile })

    test('shows the final cards, freedom month and archetype after winning', async ({ page }) => {
      await openScenario(page, 'pre-win')
      if (mobile) await page.getByTestId('tab-board').tap()
      const closingMonth = await page.getByTestId('hud-turn').innerText()
      const cards = page.getByTestId('asset-board').locator('[data-card-id]')
      const cardIds = await cards.evaluateAll((elements) => elements.map((card) => card.getAttribute('data-card-id')!))
      expect(cardIds.length).toBeGreaterThan(0)

      await settleAndDismiss(page)
      const ending = page.getByTestId('end-screen')
      await expect(ending).toBeVisible()
      await expect(ending).toHaveAttribute('data-status', 'won')
      const thumbnail = ending.getByTestId('ending-board-thumb')
      await expect(thumbnail).toBeVisible()
      const finalCards = thumbnail.getByTestId(/^ending-thumb-slot-/)
      await expect(finalCards).toHaveCount(cardIds.length)
      for (const [index, id] of cardIds.entries()) {
        const card = thumbnail.getByTestId(`ending-thumb-slot-${index}`)
        await expect(card).toBeVisible()
        await expect(card).toHaveAttribute('data-card-id', id)
      }
      const month = ending.getByTestId('ending-freedom-month')
      await expect(month).toBeVisible()
      await expect(month).toHaveAttribute('data-value', closingMonth.trim())
      const { won } = await expectArchetype(ending)
      if (!won) throw new Error('The win scenario must have a victory tagline in GAME_DESIGN §10.3')
      const tagline = ending.getByTestId('ending-tagline')
      await expect(tagline).toBeVisible()
      await expect(tagline).toHaveText(won)
      await expect(ending.getByTestId('btn-play-again')).toBeVisible()
      await expect(ending.getByTestId('btn-title')).toBeVisible()
    })

    test('shows the board and archetype without a freedom month after bankruptcy', async ({ page }) => {
      await openScenario(page, 'near-bankrupt')
      const ending = page.getByTestId('end-screen')
      for (let month = 0; month < 12 && !await ending.isVisible(); month++) {
        await settleAndDismiss(page)
      }

      await expect(ending).toBeVisible()
      await expect(ending).toHaveAttribute('data-status', 'bankrupt')
      await expect(ending.getByTestId('ending-board-thumb')).toBeVisible()
      await expectArchetype(ending)
      await expect(ending.getByTestId('ending-freedom-month')).toHaveCount(0)
    })

    test('keeps the settlement pop above the card and the multiplier clear of card details', async ({ page }) => {
      await page.clock.install()
      await openScenario(page, 'start')
      await buyIndexFund(page, mobile)
      const card = page.getByTestId('asset-0')
      const title = card.locator('.asset-heading > strong')
      await expect(title).toHaveText('指數基金')
      const endTurn = page.getByTestId('btn-end-turn')
      await expect(endTurn).toBeEnabled()
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 100))
      if (mobile) await endTurn.tap()
      else await endTurn.click()
      await page.clock.runFor(150)

      const pop = await bounds(card.getByTestId('settlement-card-pop'))
      expect(pop.y + pop.height).toBeLessThanOrEqual((await bounds(card)).y)
      const stamp = await bounds(card.getByTestId('settlement-multiplier-stamp'))
      for (const detail of [title, card.locator('.settled-cashflow'), card.getByTestId('btn-sell-0')]) {
        expectDisjoint(stamp, await bounds(detail))
      }
    })
  })
}

test.describe('820×1024 purchase stamp', () => {
  test.use({ viewport: { width: 820, height: 1024 } })

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`keeps the asset name on one line with reduced motion set to ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion })
      await openScenario(page, 'start')
      await buyIndexFund(page, false)

      const card = page.getByTestId('asset-0')
      const stamp = card.locator('.purchased-stamp')
      await expect(stamp).toHaveCSS('position', 'absolute')
      await stamp.evaluate((element, time) => {
        const animation = element.getAnimations()[0]
        animation.pause()
        animation.currentTime = time
      }, reducedMotion === 'reduce' ? 75 : 485)
      expect(await stamp.evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0)
      const stampBox = await bounds(stamp)
      expectDisjoint(stampBox, await bounds(card.getByTestId('btn-sell-0')))
      expectDisjoint(stampBox, await bounds(card.getByText('購入當月不可賣', { exact: true })))
      await stamp.evaluate((element) => element.getAnimations()[0].play())
      // Opacity starts at zero in the normal animation. Measure after the full effect.
      await page.waitForTimeout(1200)
      await expect(stamp).toHaveCSS('opacity', '0')
      const title = card.locator('.asset-heading > strong')
      await expect(title).toHaveText('指數基金')
      const lines = await title.evaluate((element) =>
        element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight))
      expect(lines).toBeGreaterThan(0)
      expect(lines).toBeLessThanOrEqual(1.5)
      expect(await page.evaluate(() => {
        const root = document.documentElement
        return [root.scrollWidth - root.clientWidth, scrollX]
      })).toEqual([0, 0])
    })
  }
})
