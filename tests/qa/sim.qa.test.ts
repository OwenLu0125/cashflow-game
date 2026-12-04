/**
 * 縮小版獨立模擬（CI 可跑）。完整 1000 局報告請用 `node tests/qa/sim.report.ts`。
 * 這裡的 `it.fails` 代表「規格目標未達成」的已知缺陷（見 docs/QA_REPORT.md），修好後請移除 `.fails`。
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadEngine, type QaEngine } from './qa-harness.ts'
import { CAREERS, runCell, type SimRow } from './sim.qa.ts'

let E: QaEngine
beforeAll(async () => {
  E = await loadEngine()
})

const avg = (rows: SimRow[]) => rows.reduce((a, r) => a + r.winRate, 0) / rows.length

describe('獨立模擬（縮小版）', () => {
  it('B-3：只按「結束回合」1000 局 × 三職業 0% 勝率、永不破產、現金有上限', () => {
    for (const c of CAREERS) {
      const r = runCell(E, 'endTurnOnly', c, 1000)
      expect(r.wins, c).toBe(0)
      expect(r.bankrupts, c).toBe(0)
      expect(r.timeouts, c).toBe(1000)
    }
  })

  it('B-1：同種子、同策略 → 結果完全相同', () => {
    for (const c of CAREERS) {
      expect(runCell(E, 'reasonable', c, 40)).toEqual(runCell(E, 'reasonable', c, 40))
    }
  })

  it('B-5：任一策略的最高現金不超過「完全不操作」的 1.25 倍（無無限賺錢）', () => {
    for (const c of CAREERS) {
      const idle = runCell(E, 'endTurnOnly', c, 30).maxCash
      for (const s of ['randomBal6', 'reasonable', 'arbitrage'] as const) {
        const r = runCell(E, s, c, 120)
        expect(r.maxCash, `${s}/${c}`).toBeLessThanOrEqual(idle * 1.25)
      }
    }
  })

  it('套利（衰退買 / 繁榮賣 + 槓桿）：無法達到「必勝」，且無破產', () => {
    for (const c of CAREERS) {
      const r = runCell(E, 'arbitrage', c, 200)
      expect(r.winRate, c).toBeLessThan(0.97)
      expect(r.bankrupts).toBe(0)
    }
  })

  it('高槓桿 reckless 玩法在 rider 可破產（唯一可達路徑，見 CQ-004）', () => {
    expect(runCell(E, 'reckless', 'rider', 300).bankrupts).toBeGreaterThan(0)
  })

  // CQ-003：BALANCE B-2 目標「合理玩法平均 40–55%」
  it.fails('CQ-003：B-2 合理玩法三職業平均勝率落在 40–55%', () => {
    const rows = CAREERS.map((c) => runCell(E, 'reasonable', c, 150))
    const a = avg(rows)
    expect(a).toBeGreaterThanOrEqual(0.4)
    expect(a).toBeLessThanOrEqual(0.55)
  })

  // CQ-003：B-6 平均勝利月份 16–22
  it.fails('CQ-003：B-6 合理玩法平均勝利月份在 16–22', () => {
    for (const c of CAREERS) {
      const r = runCell(E, 'reasonable', c, 150)
      expect(r.avgWinTurn, c).toBeGreaterThanOrEqual(16)
      expect(r.avgWinTurn, c).toBeLessThanOrEqual(22)
    }
  })

  // CQ-004：B-4 隨機玩法 < 15%（每職業）
  it.fails('CQ-004：B-4 隨機玩法（每職業）勝率 < 15%', () => {
    for (const c of CAREERS) {
      expect(runCell(E, 'randomBal6', c, 300).winRate, c).toBeLessThan(0.15)
    }
  })

  // CQ-005：破產結局在一般（非刻意）玩法中應可達
  it.fails('CQ-005：非刻意玩法下破產結局可達（合理/套利/隨機合計 > 0）', () => {
    let b = 0
    for (const c of CAREERS) for (const s of ['randomBal6', 'randomLegal', 'reasonable', 'arbitrage'] as const) b += runCell(E, s, c, 100).bankrupts
    expect(b).toBeGreaterThan(0)
  })
})
