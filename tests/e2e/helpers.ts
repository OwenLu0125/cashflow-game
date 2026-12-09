import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

export const startingCash = { nurse: 3000, rider: 1000, engineer: 3000 } as const
export type Career = keyof typeof startingCash
export const assets = (page: Page) => page.locator('[data-testid^="asset-"][data-asset-id]')
export const badBodyText = /NaN|undefined|Infinity|\[object/

export function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  return () => expect(errors, errors.join('\n')).toEqual([])
}

export async function startGame(page: Page, career: Career, options: { defaultAnimation?: boolean; gameRandom?: number } = {}) {
  if (!options.defaultAnimation) {
    await page.addInitScript(() => localStorage.setItem('cq.animSpeed', 'instant'))
  }
  if (options.gameRandom !== undefined) {
    // The UI derives each run's seed from Date.now() and Math.random(). Fixed time keeps animations running.
    await page.clock.setFixedTime(0)
    await page.addInitScript((random) => { Math.random = () => random }, options.gameRandom)
  }
  await page.goto('/')
  await page.getByTestId('btn-new-run').click()
  await page.getByTestId(`profession-${career}`).click()
  await expect(page.getByTestId('hud-turn')).toHaveAttribute('data-value', '1')
  await expect(page.getByTestId('hud-cash')).toHaveAttribute('data-value', String(startingCash[career]))
}

export async function hudNumber(page: Page, name: 'turn' | 'cash') {
  const value = await page.getByTestId(`hud-${name}`).getAttribute('data-value')
  expect(value, `hud-${name}`).toMatch(/^-?\d+$/)
  return Number(value)
}

export async function center(button: Locator) {
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  if (!box) throw new Error('The button has no bounding box')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

export async function dismissSettlement(page: Page) {
  const skip = page.getByTestId('btn-settlement-skip')
  if (await skip.isVisible()) await skip.click()
  await expect(page.getByTestId('settlement')).toHaveCount(0)
}

export async function reachPendingChoice(page: Page, mobile: boolean) {
  // With gameRandom 0.04, the rider draws the rent choice in month 2.
  await page.getByTestId('btn-end-turn').click()
  await dismissSettlement(page)
  if (mobile) await page.getByTestId('tab-event').click()
  const event = page.getByTestId('event-panel')
  await expect(event).toHaveAttribute('data-pending', 'true')
  return event
}

function seededRandom(seed: number) {
  let state = (seed * 2654435761) >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

async function clickIfEnabled(button: Locator) {
  if (await button.isVisible() && await button.isEnabled()) await button.click()
}

async function playMonth(page: Page, mobile: boolean, random: () => number) {
  const id = (name: string) => page.getByTestId(name)
  if (mobile) await id('tab-event').click()
  const event = id('event-panel')
  if (await event.getAttribute('data-pending') === 'true') {
    const options = random() < 0.5 ? ['A', 'B'] : ['B', 'A']
    for (const option of options) {
      const button = id(`btn-event-${option}`)
      if (!await button.isEnabled()) continue
      await button.click()
      break
    }
    await expect(event).toHaveAttribute('data-pending', 'false')
  }

  if (mobile) await id('tab-market').click()
  for (let purchase = 0; purchase < 2; purchase++) {
    const offer = page.locator('[data-testid^="offer-"][data-can-buy="true"]').first()
    if (!await offer.count()) break
    const index = (await offer.getAttribute('data-testid'))?.split('-').at(-1)
    if (mobile) await offer.locator('.card-control').click()
    await id(`btn-buy-${index}`).click()
  }

  // The scratch bot only visits the board when assets are already mounted.
  const assetCount = await assets(page).count()
  if (assetCount && random() < 0.4) {
    const index = Math.floor(random() * assetCount)
    await clickIfEnabled(id(`btn-move-right-${index}`))
    if (random() < 0.3) await clickIfEnabled(id(`btn-sell-${index}`))
  }
  if (random() < 0.2) {
    await id('btn-loans').click()
    await clickIfEnabled(id('btn-borrow'))
    if (random() < 0.7) await clickIfEnabled(page.getByTestId(/^btn-repay-all-/).first())
    await page.keyboard.press('Escape')
  }
  if (random() < 0.3) await clickIfEnabled(id('btn-reroll'))
}

async function checkGame(page: Page, previousTurn: number, checkErrors: () => void, step: string) {
  const snapshot = await page.evaluate(() => ({
    body: document.body.innerText,
    ended: Boolean(document.querySelector('[data-testid="end-screen"]')),
    hud: Object.fromEntries(Array.from(document.querySelectorAll('[data-testid^="hud-"][data-value]'),
      (element) => [element.getAttribute('data-testid'), element.getAttribute('data-value')])),
  }))
  checkErrors()
  expect(snapshot.body, step).not.toMatch(badBodyText)
  if (snapshot.ended) return previousTurn

  for (const id of ['hud-turn', 'hud-cash', 'hud-salary', 'hud-expenses', 'hud-interest', 'hud-streak', 'hud-mult']) {
    expect(snapshot.hud[id], `${step}: ${id}`).toBeDefined()
  }
  for (const [id, value] of Object.entries(snapshot.hud)) {
    expect(value, `${step}: ${id}`).toMatch(/^-?\d+$/)
    expect(Number.isInteger(Number(value)), `${step}: ${id}`).toBe(true)
  }
  const turn = Number(snapshot.hud['hud-turn'])
  expect(turn, step).toBeGreaterThanOrEqual(Math.max(1, previousTurn))
  expect(turn, step).toBeLessThanOrEqual(24)
  return turn
}

export async function playToEnd(page: Page, mobile: boolean, checkErrors: () => void) {
  const random = seededRandom(2)
  const end = page.getByTestId('end-screen')
  let turn = await checkGame(page, 1, checkErrors, 'start')
  for (let step = 1; step <= 60 && !await end.count(); step++) {
    await playMonth(page, mobile, random)
    turn = await checkGame(page, turn, checkErrors, `step ${step} before settlement`)
    await page.getByTestId('btn-end-turn').click()
    await dismissSettlement(page)
    turn = await checkGame(page, turn, checkErrors, `step ${step} after settlement`)
  }
  await expect(end, 'the run should finish within 60 loops').toBeVisible()
  return end
}
