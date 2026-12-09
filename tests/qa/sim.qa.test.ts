/**
 * 獨立模擬（CI 版）：D-006 平衡目標（docs/BALANCE.md §0）。完整 21 格報告用 `node tests/qa/sim.report.ts 1000`。
 * 種子固定（`qa-sim-<職業>-<n>`），所以結果可重現；這些測試是「回歸護欄」，不是統計顯著性檢定。
 * 注意：B-2 主要基準（引擎 sim 的 reasonable bot 每職業 40–55%）由引擎 PR 的 `src/engine/__tests__` 負責；這裡檢查 QA 自行實作的 bot。
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadEngine, type QaEngine } from './qa-harness.ts'
import { CAREERS, runCell, type SimRow } from './sim.qa.ts'

let E: QaEngine
beforeAll(async () => {
  E = await loadEngine()
})

const N = 1000
const avg = (rows: SimRow[], f: (r: SimRow) => number) => rows.reduce((a, r) => a + f(r), 0) / rows.length
const cells = new Map<string, SimRow>()
const cell = (s: Parameters<typeof runCell>[1], c: (typeof CAREERS)[number]): SimRow => {
  const k = `${s}/${c}`
  if (!cells.has(k)) cells.set(k, runCell(E, s, c, N))
  return cells.get(k)!
}

describe('獨立模擬（D-006 目標，各職業 1,000 局）', () => {
  it('B-3：只按「結束回合」永遠不會贏（兩種變體 × 三職業）', () => {
    for (const s of ['endTurnOnly', 'endTurnOnlyFirst'] as const) for (const c of CAREERS) expect(cell(s, c).wins, `${s}/${c}`).toBe(0)
  })

  it('B-1：同種子、同策略 → 結果完全相同', () => {
    for (const c of CAREERS) expect(runCell(E, 'reasonable', c, 40)).toEqual(runCell(E, 'reasonable', c, 40))
  })

  it('B-5：任何策略的最高現金都在合理範圍（無無限賺錢；觀察最大值 ≈ 45k）', () => {
    for (const s of ['endTurnOnly', 'randomBal6', 'reasonable', 'arbitrage'] as const)
      for (const c of CAREERS) expect(cell(s, c).maxCash, `${s}/${c}`).toBeLessThanOrEqual(100_000)
  })

  it('B-2（次要）：QA 貪婪 bot 三職業平均勝率 55–65%', () => {
    const a = avg(CAREERS.map((c) => cell('reasonable', c)), (r) => r.winRate)
    expect(a).toBeGreaterThanOrEqual(0.55)
    expect(a).toBeLessThanOrEqual(0.65)
  })

  it('B-4：隨機玩法（randomBal6 / randomLegal）任何職業勝率 ≤ 15%', () => {
    for (const s of ['randomBal6', 'randomLegal'] as const) for (const c of CAREERS) expect(cell(s, c).winRate, `${s}/${c}`).toBeLessThanOrEqual(0.15)
  })

  it('B-6：QA 貪婪 bot 的平均勝利月份每職業落在 16–22', () => {
    for (const c of CAREERS) {
      const w = cell('reasonable', c).avgWinTurn!
      expect(w, c).toBeGreaterThanOrEqual(16)
      expect(w, c).toBeLessThanOrEqual(22)
    }
  })

  it('B-8：QA 貪婪 bot 三職業平均破產率 10–20%（< 10% 即 P1，CQ-005）', () => {
    const b = avg(CAREERS.map((c) => cell('reasonable', c)), (r) => r.bankrupts / r.games)
    expect(b).toBeGreaterThanOrEqual(0.1)
    expect(b).toBeLessThanOrEqual(0.2)
  })

  it('製作人上限：外送騎士合理玩法破產率 ≤ 22%（已知：點估計貼著上限，95% CI 上緣 > 22%，見 QA_REPORT CQ-009）', () => {
    const r = cell('reasonable', 'rider')
    expect(r.bankrupts / r.games).toBeLessThanOrEqual(0.22)
  })

  it('B-9：套利＋槓桿 bot 勝率不高於 QA 貪婪 bot + 10 點（平均）', () => {
    const a = avg(CAREERS.map((c) => cell('arbitrage', c)), (r) => r.winRate)
    const g = avg(CAREERS.map((c) => cell('reasonable', c)), (r) => r.winRate)
    expect(a).toBeLessThanOrEqual(g + 0.1)
  })

  it('沒有單一必勝策略：任何策略任何職業勝率 < 75%', () => {
    for (const s of ['randomBal6', 'reasonable', 'arbitrage'] as const) for (const c of CAREERS) expect(cell(s, c).winRate, `${s}/${c}`).toBeLessThan(0.75)
  })

  it('破產結局可達：貪婪 / 套利 / 隨機玩法皆有破產（CQ-005 已解）', () => {
    for (const s of ['reasonable', 'arbitrage', 'randomBal6'] as const) expect(CAREERS.reduce((a, c) => a + cell(s, c).bankrupts, 0), s).toBeGreaterThan(0)
  })
})
