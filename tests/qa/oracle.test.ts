/**
 * oracle.ts 自我驗證：以 GAME_DESIGN / BALANCE 速查表的數字「手算」的期望值，
 * 證明參考實作本身正確，之後才能拿它去檢驗引擎。
 * 每個期望值旁以註解寫出手算過程。行號為 `main` @ 6bec0fe。
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CARDS,
  CYCLES,
  PROFESSIONS,
  SPEC,
  assetLoanPrincipal,
  baselinePassive,
  boardPassive,
  canSell,
  ceilDiv,
  creditLimit,
  dealPrice,
  downPayment,
  e12Tax,
  expenseFloor,
  floorDiv,
  liquidationNetWorth,
  loanInterest,
  monthlyExpenses,
  monthlyNet,
  raisedSalary,
  rerollCost,
  saleProceeds,
  sellPrice,
  settle,
  totalInterest,
  winCheck,
  type CardSpec,
  type Cycle,
  type SettleInput,
} from './oracle.ts'

const card = (id: string): CardSpec => CARDS[id]
const board = (...ids: string[]): CardSpec[] => ids.map(card)

describe('oracle：整數除法', () => {
  it('floorDiv / ceilDiv 對正負數正確，且不產生 -0', () => {
    expect(floorDiv(7, 2)).toBe(3)
    expect(ceilDiv(7, 2)).toBe(4)
    expect(floorDiv(-7, 2)).toBe(-4)
    expect(ceilDiv(-7, 2)).toBe(-3)
    expect(floorDiv(-1, 2)).toBe(-1)
    expect(ceilDiv(-1, 2)).toBe(0)
    expect(ceilDiv(0, 5)).toBe(0)
    expect(floorDiv(0, 5)).toBe(0)
    expect(ceilDiv(10, 5)).toBe(2)
  })
})

describe('oracle：頭期、成交價、資產貸款（GD L78）', () => {
  it('停車位 H3：平穩 / 衰退 / 繁榮', () => {
    // 平穩：4000×100×25/10000 = 1000；成交價 4000；貸款 3000
    expect(downPayment(card('H3'), 'stable')).toBe(1000)
    expect(dealPrice(card('H3'), 'stable')).toBe(4000)
    expect(assetLoanPrincipal(card('H3'), 'stable')).toBe(3000)
    // 衰退（買價 85%）：4000×85×25/10000 = 850；成交價 3400；貸款 2550
    expect(downPayment(card('H3'), 'recession')).toBe(850)
    expect(dealPrice(card('H3'), 'recession')).toBe(3400)
    expect(assetLoanPrincipal(card('H3'), 'recession')).toBe(2550)
    // 繁榮（買價 110%）：4000×110×25/10000 = 1100；成交價 4400；貸款 3300
    expect(downPayment(card('H3'), 'boom')).toBe(1100)
    expect(dealPrice(card('H3'), 'boom')).toBe(4400)
    expect(assetLoanPrincipal(card('H3'), 'boom')).toBe(3300)
  })

  it('其他頭期比例：H1 20%、B3 50%、B7 30%、H4 繁榮', () => {
    expect(downPayment(card('H1'), 'stable')).toBe(1200) // 6000×20%
    expect(assetLoanPrincipal(card('H1'), 'stable')).toBe(4800)
    expect(downPayment(card('B3'), 'stable')).toBe(8000) // 16000×50%
    expect(assetLoanPrincipal(card('B3'), 'stable')).toBe(8000)
    expect(downPayment(card('B7'), 'stable')).toBe(13500) // 45000×30%
    expect(assetLoanPrincipal(card('B7'), 'stable')).toBe(31500)
    expect(downPayment(card('B7'), 'recession')).toBe(11475) // 45000×85%=38250；×30%
    expect(assetLoanPrincipal(card('B7'), 'recession')).toBe(26775) // 38250−11475
    // H4 繁榮：32000×110% = 35200；頭期 7040（20%）；貸款 28160
    expect(dealPrice(card('H4'), 'boom')).toBe(35200)
    expect(downPayment(card('H4'), 'boom')).toBe(7040)
    expect(assetLoanPrincipal(card('H4'), 'boom')).toBe(28160)
  })

  it('全額現金卡沒有貸款；公債不受景氣影響（BAL L70）', () => {
    expect(downPayment(card('M1'), 'stable')).toBe(3000)
    expect(downPayment(card('M1'), 'boom')).toBe(3300) // 3000×110%
    expect(downPayment(card('M1'), 'recession')).toBe(2550) // 3000×85%
    expect(assetLoanPrincipal(card('M1'), 'boom')).toBe(0)
    for (const cy of ['stable', 'boom', 'recession'] as Cycle[]) {
      expect(downPayment(card('M5'), cy)).toBe(5000)
      expect(sellPrice(card('M5'), cy)).toBe(4500) // 5000×90%
    }
  })

  it('頭期無條件進位（ceil）、成交價無條件捨去（floor）', () => {
    const odd: CardSpec = { id: 'X', tag: 'property', tier: 1, price: 1001, downPct: 25, cashflow: 0 }
    // 1001×85×25/10000 = 212.7125 → ceil 213
    expect(downPayment(odd, 'recession')).toBe(213)
    // 成交價 1001×85/100 = 850.85 → floor 850；貸款 850−213 = 637
    expect(dealPrice(odd, 'recession')).toBe(850)
    expect(assetLoanPrincipal(odd, 'recession')).toBe(637)
  })
})

describe('oracle：賣出（GD L79）', () => {
  it('停車位 H3 售價：平穩 / 繁榮 / 衰退', () => {
    expect(sellPrice(card('H3'), 'stable')).toBe(3600) // 4000×90%
    expect(sellPrice(card('H3'), 'boom')).toBe(3960) // 4000×90%×110%
    expect(sellPrice(card('H3'), 'recession')).toBe(2880) // 4000×90%×80%
  })

  it('售價無條件捨去', () => {
    const odd: CardSpec = { id: 'X', tag: 'property', tier: 1, price: 1001, downPct: 100, cashflow: 0 }
    expect(sellPrice(odd, 'stable')).toBe(900) // 900.9 → 900
  })

  it('賣出餘額 = 售價 − 資產貸款；衰退賣出 H3 會是負餘額', () => {
    // 平穩買入貸款 3000
    expect(saleProceeds(card('H3'), 'stable', 3000)).toBe(600) // 3600−3000
    expect(saleProceeds(card('H3'), 'recession', 3000)).toBe(-120) // 2880−3000
  })

  it('購入當月不可賣；餘額為負時現金須足夠', () => {
    expect(canSell({ boughtTurn: 3, currentTurn: 3, cash: 99999, proceeds: 600 })).toBe(false)
    expect(canSell({ boughtTurn: 3, currentTurn: 4, cash: 0, proceeds: 600 })).toBe(true)
    expect(canSell({ boughtTurn: 3, currentTurn: 4, cash: 119, proceeds: -120 })).toBe(false)
    expect(canSell({ boughtTurn: 3, currentTurn: 4, cash: 120, proceeds: -120 })).toBe(true)
  })

  it('B-5：任何卡、任何景氣下，「買入後立刻以同景氣賣出」淨值一定減少（不是無限金錢）', () => {
    for (const cd of Object.values(CARDS)) {
      for (const cy of ['stable', 'boom', 'recession'] as Cycle[]) {
        const cash = 1_000_000
        const before = liquidationNetWorth({ cash, board: [], cycle: cy, totalDebt: 0 })
        const down = downPayment(cd, cy)
        const loan = assetLoanPrincipal(cd, cy)
        const after = liquidationNetWorth({ cash: cash - down, board: [cd], cycle: cy, totalDebt: loan })
        expect(after - before, `${cd.id}@${cy}`).toBeLessThan(0)
      }
    }
    // 手算：H3 平穩 −1000 + 3600 − 3000 = −400；繁榮 −1100+3960−3300 = −440；衰退 −850+2880−2550 = −520
    const nw = (cy: Cycle): number =>
      liquidationNetWorth({
        cash: -downPayment(card('H3'), cy),
        board: [card('H3')],
        cycle: cy,
        totalDebt: assetLoanPrincipal(card('H3'), cy),
      })
    expect(nw('stable')).toBe(-400)
    expect(nw('boom')).toBe(-440)
    expect(nw('recession')).toBe(-520)
  })

  it('重抽費用 200、400、600…（BAL L40）', () => {
    expect([0, 1, 2, 3].map(rerollCost)).toEqual([200, 400, 600, 800])
  })
})

describe('oracle：利息與信用額度（GD L44、L47、§2 步驟 4）', () => {
  it('單筆利息 ceil', () => {
    expect(loanInterest(1000, 50)).toBe(5) // 5.0
    expect(loanInterest(1100, 50)).toBe(6) // 5.5 → 6
    expect(loanInterest(2550, 50)).toBe(13) // 12.75 → 13
    expect(loanInterest(3300, 50)).toBe(17) // 16.5 → 17
    expect(loanInterest(1000, 150)).toBe(15)
    expect(loanInterest(1000, 300)).toBe(30)
    expect(loanInterest(12000, 150)).toBe(180)
    expect(loanInterest(0, 150)).toBe(0)
  })

  it('各筆各自進位：兩筆 1100@50 = 6+6 = 12，不是總和進位的 11', () => {
    expect(
      totalInterest([
        { principal: 1100, rateBp: 50 },
        { principal: 1100, rateBp: 50 },
      ]),
    ).toBe(12)
    // 另一組：13 + 17 + 15 = 45
    expect(
      totalInterest([
        { principal: 2550, rateBp: 50 },
        { principal: 3300, rateBp: 50 },
        { principal: 1000, rateBp: 150 },
      ]),
    ).toBe(45)
  })

  it('信用額度 = 3×薪資 + 3×上次結算被動收入', () => {
    expect(creditLimit(PROFESSIONS.nurse.salary, 0)).toBe(12000)
    expect(creditLimit(PROFESSIONS.nurse.salary, 1000)).toBe(15000)
    expect(creditLimit(PROFESSIONS.rider.salary, 0)).toBe(7800)
    expect(creditLimit(PROFESSIONS.engineer.salary, 0)).toBe(16800)
  })
})

describe('oracle：複利倍率順序（GD §2，L53–59、L72）', () => {
  it('例：+0.1 再 ×1.2 = 1320；×1.2 再 +0.1 = 1300', () => {
    const a = boardPassive(board('M1', 'M4'), { cycle: 'stable' })
    expect(a.mult).toBe(1320) // 1000+100=1100；1100×1200/1000=1320
    const b = boardPassive(board('M4', 'M1'), { cycle: 'stable' })
    expect(b.mult).toBe(1300) // 1000×1200/1000=1200；+100=1300
  })

  it('同樣 base 80 下，排列影響被動收入：105 vs 104', () => {
    expect(boardPassive(board('M1', 'M4'), { cycle: 'stable' }).passive).toBe(105) // 80×1320/1000=105.6
    expect(boardPassive(board('M4', 'M1'), { cycle: 'stable' }).passive).toBe(104) // 80×1300/1000=104
  })

  it('太陽能板 F3（+50）與 M1（+100）、M4（×1.2）的排列', () => {
    expect(boardPassive(board('M1', 'F3', 'M4'), { cycle: 'stable' }).mult).toBe(1380) // 1100→1150→1380
    expect(boardPassive(board('F3', 'M1', 'M4'), { cycle: 'stable' }).mult).toBe(1380) // 1050→1150→1380
    expect(boardPassive(board('M4', 'M1', 'F3'), { cycle: 'stable' }).mult).toBe(1350) // 1200→1300→1350
    expect(boardPassive(board('M1', 'F3', 'M4'), { cycle: 'stable' }).passive).toBe(110) // 80×1380/1000=110.4
  })

  it('兩張 ×1.2 連乘 = 1440', () => {
    expect(boardPassive(board('M4', 'M4'), { cycle: 'stable' }).mult).toBe(1440)
  })

  it('「×」每張套用後立即 floor（合成卡 ×1.333）', () => {
    const x: CardSpec = { id: 'X', tag: 'market', tier: 1, price: 1, downPct: 100, cashflow: 0, multTimes: 1333 }
    // 1100×1333/1000 = 1466.3 → 1466（不是等到最後才 floor）
    const r = boardPassive([card('M1'), x], { cycle: 'stable' })
    expect(r.mult).toBe(1466)
    // 再套一次：1466×1333/1000 = 1954.178 → 1954
    expect(boardPassive([card('M1'), x, x], { cycle: 'stable' }).mult).toBe(1954)
  })

  it('倍率作用在 base 總和（含倍率卡右邊的卡）：B1+M1+B2+M4+H1', () => {
    const r = boardPassive(board('B1', 'M1', 'B2', 'M4', 'H1'), { cycle: 'stable' })
    expect(r.cards).toEqual([200, 80, 670, 0, 270])
    expect(r.base).toBe(1220)
    expect(r.mult).toBe(1320)
    expect(r.passive).toBe(1610) // 1220×1320/1000 = 1610.4
  })

  it('空資產板：passive 0、mult 1000', () => {
    expect(boardPassive([], { cycle: 'stable' })).toEqual({ cards: [], base: 0, mult: 1000, passive: 0 })
  })
})

describe('oracle：景氣、協同與職業加成', () => {
  it('停車位 H3：繁榮 ×1.5，其餘景氣不變', () => {
    expect(boardPassive(board('H3'), { cycle: 'boom' }).passive).toBe(255) // 170×1500/1000
    expect(boardPassive(board('H3'), { cycle: 'stable' }).passive).toBe(170)
    expect(boardPassive(board('H3'), { cycle: 'recession' }).passive).toBe(170)
    expect(baselinePassive(board('H3'))).toBe(170)
  })

  it('高股息股 M2：衰退 ×0.5', () => {
    expect(boardPassive(board('M2'), { cycle: 'recession' }).passive).toBe(165) // 330×500/1000
    expect(boardPassive(board('M2'), { cycle: 'stable' }).passive).toBe(330)
    expect(boardPassive(board('M2'), { cycle: 'boom' }).passive).toBe(330)
    expect(baselinePassive(board('M2'))).toBe(330)
  })

  it('公債 M5 現金流不受景氣影響', () => {
    expect(boardPassive(board('M5'), { cycle: 'recession' }).passive).toBe(250)
    expect(boardPassive(board('M5'), { cycle: 'boom' }).passive).toBe(250)
  })

  it('協同：包租聯盟 H5「每張其他房產 +80」', () => {
    expect(boardPassive(board('H5'), { cycle: 'stable' }).passive).toBe(400)
    // H5 = 400 + 80×2 = 560；H1 270；H3 170 → 1000
    expect(boardPassive(board('H5', 'H1', 'H3'), { cycle: 'stable' }).passive).toBe(1000)
    // 兩張 H5 互相加成：各 400+80 = 480 → 960
    expect(boardPassive(board('H5', 'H5'), { cycle: 'stable' }).passive).toBe(960)
    // 繁榮下 H3 變 255：560+270+255
    expect(boardPassive(board('H5', 'H1', 'H3'), { cycle: 'boom' }).passive).toBe(1085)
  })

  it('協同：自動販賣機 B5「每張其他實體 +30」、個人部落格 D1「每張其他數位 +40」', () => {
    expect(boardPassive(board('B5', 'B1'), { cycle: 'stable' }).passive).toBe(360) // 160 + 200
    expect(boardPassive(board('B5', 'B5'), { cycle: 'stable' }).passive).toBe(320) // 160 + 160
    expect(boardPassive(board('D1', 'D2'), { cycle: 'stable' }).passive).toBe(410) // 120 + 290
  })

  it('工程師：數位卡 floor(card_cf × 125 / 100)（GD L56）', () => {
    const eng = { cycle: 'stable' as Cycle, digitalPct: PROFESSIONS.engineer.digitalPct }
    expect(boardPassive(board('D1'), eng).passive).toBe(100) // 80×1.25
    // D1=120→150；D2=290→362.5→362
    const r = boardPassive(board('D1', 'D2'), eng)
    expect(r.cards).toEqual([150, 362])
    expect(r.passive).toBe(512)
    // D1=120→150；D3=470→587.5→587
    expect(boardPassive(board('D1', 'D3'), eng).passive).toBe(737)
    // 非數位卡不受影響
    expect(boardPassive(board('H1'), eng).passive).toBe(270)
    // 基準被動收入仍含職業加成（職業加成不是景氣係數）
    expect(baselinePassive(board('D2'), { digitalPct: 125 })).toBe(362)
  })
})

describe('oracle：支出與淨月現金流（GD L43–48）', () => {
  const nurseStart = 2600
  it('支出下限 = floor(開局支出 × 60%)', () => {
    expect(expenseFloor(2600)).toBe(1560)
    expect(expenseFloor(1800)).toBe(1080)
    expect(expenseFloor(3400)).toBe(2040)
  })

  it('節流卡扣支出；不會低於下限', () => {
    const f = expenseFloor(nurseStart)
    expect(monthlyExpenses({ itemsTotal: 2600, delta: 0, board: [], floor: f })).toBe(2600)
    expect(monthlyExpenses({ itemsTotal: 2600, delta: 0, board: board('F1', 'F2'), floor: f })).toBe(2400) // −120−80
    expect(monthlyExpenses({ itemsTotal: 2600, delta: 0, board: board('F1', 'F2', 'F3'), floor: f })).toBe(2250) // −350
    expect(monthlyExpenses({ itemsTotal: 2600, delta: 150, board: [], floor: f })).toBe(2750) // E09 A
    expect(monthlyExpenses({ itemsTotal: 2600, delta: -2000, board: [], floor: f })).toBe(1560) // 600 → 夾在下限
  })

  it('淨月現金流 = 薪資 + 被動收入 − 總支出', () => {
    expect(monthlyNet(4000, 0, 2600)).toBe(1400) // 護理師空板
    expect(monthlyNet(2600, 0, 1800)).toBe(800) // 外送騎士
    expect(monthlyNet(5600, 0, 3400)).toBe(2200) // 工程師
    // 護理師 + H1（貸款 4800 → 利息 24）：4000 + 270 − (2600 + 24) = 1646
    expect(monthlyNet(4000, 270, 2600 + loanInterest(4800, 50))).toBe(1646)
  })
})

describe('oracle：事件數字（BAL §4）', () => {
  it('E02 加薪 5%，floor 到 10 元', () => {
    expect(raisedSalary(4000)).toBe(4200)
    expect(raisedSalary(2600)).toBe(2730)
    expect(raisedSalary(5600)).toBe(5880)
    expect(raisedSalary(3333)).toBe(3490) // 3333×1.05=3499.65 → 3499 → 3490
  })
  it('E12 稅務提醒 −floor(被動×10%)', () => {
    expect(e12Tax(2000)).toBe(-200)
    expect(e12Tax(2999)).toBe(-299)
  })
})

describe('oracle：勝利判定（D-005；GD L66–68）', () => {
  it('相等算達標（≥）；差 1 就不算，並歸零連勝', () => {
    expect(winCheck({ streakBefore: 0, baselinePassive: 2150, totalExpense: 2150 })).toEqual({ met: true, streak: 1, won: false })
    expect(winCheck({ streakBefore: 0, baselinePassive: 2149, totalExpense: 2150 })).toEqual({ met: false, streak: 0, won: false })
  })
  it('連續 2 回合才算勝；中間斷掉歸零', () => {
    expect(winCheck({ streakBefore: 1, baselinePassive: 3000, totalExpense: 2999 })).toEqual({ met: true, streak: 2, won: true })
    expect(winCheck({ streakBefore: 1, baselinePassive: 2999, totalExpense: 3000 })).toEqual({ met: false, streak: 0, won: false })
  })
  it('單月達標不算勝（streak 1 < 2）', () => {
    expect(winCheck({ streakBefore: 0, baselinePassive: 9999, totalExpense: 1 }).won).toBe(false)
  })
})

describe('oracle：完整結算 settle（GD §2 步驟 1–9）', () => {
  const nurse = (over: Partial<SettleInput> = {}): SettleInput => ({
    turn: 1,
    cash: PROFESSIONS.nurse.startingCash,
    salary: PROFESSIONS.nurse.salary,
    expenseItemsTotal: 2600,
    expenseDelta: 0,
    expenseFloor: 1560,
    loans: [],
    board: [],
    cycle: 'stable',
    lastSettledPassive: 0,
    eventCash: 0,
    winStreak: 0,
    ...over,
  })
  const rider = (over: Partial<SettleInput> = {}): SettleInput => ({
    turn: 5,
    cash: 1000,
    salary: 2600,
    expenseItemsTotal: 1800,
    expenseDelta: -720, // 支出 1800−720 = 1080 = 下限
    expenseFloor: 1080,
    loans: [],
    board: [],
    cycle: 'stable',
    lastSettledPassive: 0,
    eventCash: 0,
    winStreak: 0,
    ...over,
  })

  it('護理師第 1 月空板：現金 3000 + 4000 − 2600 = 4400；連勝 0', () => {
    const r = settle(nurse())
    expect(r.passive).toBe(0)
    expect(r.totalExpense).toBe(2600)
    expect(r.monthlyNet).toBe(1400)
    expect(r.cashAfter).toBe(4400)
    expect(r.winStreak).toBe(0)
    expect(r.status).toEqual({ kind: 'playing' })
  })

  it('事件一次性金額與延遲返還計入現金（GD L62）', () => {
    const r = settle(nurse({ eventCash: -600, payout: 500 }))
    expect(r.cashAfter).toBe(3000 + 4000 - 2600 - 600 + 500)
  })

  // 板子 B1+B2+B3 = 200+670+1280 = 2150；支出 2600−450 = 2150
  const eqBoard = board('B1', 'B2', 'B3')
  it('邊界：基準被動收入 == 總支出 → 達標；連勝 0→1 仍在進行', () => {
    const r = settle(nurse({ turn: 6, board: eqBoard, expenseDelta: -450, winStreak: 0 }))
    expect(r.baselinePassive).toBe(2150)
    expect(r.totalExpense).toBe(2150)
    expect(r.winConditionMet).toBe(true)
    expect(r.winStreak).toBe(1)
    expect(r.status).toEqual({ kind: 'playing' })
  })
  it('連勝 1→2 → won', () => {
    const r = settle(nurse({ turn: 7, board: eqBoard, expenseDelta: -450, winStreak: 1 }))
    expect(r.winStreak).toBe(2)
    expect(r.status).toEqual({ kind: 'won' })
  })
  it('邊界：總支出多 1 元 → 不達標，連勝歸零', () => {
    const r = settle(nurse({ turn: 7, board: eqBoard, expenseDelta: -449, winStreak: 1 }))
    expect(r.totalExpense).toBe(2151)
    expect(r.winConditionMet).toBe(false)
    expect(r.winStreak).toBe(0)
    expect(r.status).toEqual({ kind: 'playing' })
  })

  it('D-005：繁榮加成不算進勝利判定（H3 繁榮 255 > 170）', () => {
    // rider 支出 1080；板 H3+B2+B1：基準 170+670+200=1040 < 1080；繁榮實收 255+670+200=1125 ≥ 1080
    const r = settle(rider({ board: board('H3', 'B2', 'B1'), cycle: 'boom' }))
    expect(r.passive).toBe(1125)
    expect(r.baselinePassive).toBe(1040)
    expect(r.winConditionMet).toBe(false)
    expect(r.winStreak).toBe(0)
    expect(r.cashAfter).toBe(1000 + 2600 + 1125 - 1080) // 實際現金照繁榮收入入帳
  })
  it('D-005：衰退減收不影響勝利判定（M2 衰退 165，基準 330）', () => {
    // 基準 330+670+200 = 1200 ≥ 1080 → 達標；衰退實收 165+670+200 = 1035 < 1080 仍算達標
    const r = settle(rider({ board: board('M2', 'B2', 'B1'), cycle: 'recession' }))
    expect(r.passive).toBe(1035)
    expect(r.baselinePassive).toBe(1200)
    expect(r.winConditionMet).toBe(true)
    expect(r.winStreak).toBe(1)
    expect(r.monthlyNet).toBe(2600 + 1035 - 1080)
  })

  it('利息計入總支出並影響勝利判定（基準 1200，支出 1080）', () => {
    const b = board('M2', 'B2', 'B1')
    // 本金 24000@50 → 利息 120 → 總支出 1200 == 基準 → 達標
    expect(settle(rider({ board: b, loans: [{ principal: 24000, rateBp: 50 }] })).winConditionMet).toBe(true)
    // 本金 24001@50 → 120.005 → 121 → 總支出 1201 > 1200 → 不達標
    const r = settle(rider({ board: b, loans: [{ principal: 24001, rateBp: 50 }] }))
    expect(r.interest).toBe(121)
    expect(r.winConditionMet).toBe(false)
  })

  it('現金 < 0：以 1000 為單位自動借緊急信貸（信用足夠）', () => {
    // 護理師：現金 100，支出 +2000 → 4600；淨 4000−4600 = −600 → 現金 −500 → 借 1000 → 500
    const r = settle(nurse({ cash: 100, expenseDelta: 2000 }))
    expect(r.cashBeforeEmergency).toBe(-500)
    expect(r.emergencyLoan).toBe(1000)
    expect(r.cashAfter).toBe(500)
    expect(r.bankrupt).toBe(false)
  })

  it('破產：現金 < 0 且信用額度不足（額度 12000，已借 12000）', () => {
    // 利息 180；總支出 4600+180 = 4780；現金 0+4000−4780 = −780；需借 1000；12000+1000 > 12000
    const r = settle(nurse({ turn: 9, cash: 0, expenseDelta: 2000, loans: [{ principal: 12000, rateBp: 150 }] }))
    expect(r.interest).toBe(180)
    expect(r.cashBeforeEmergency).toBe(-780)
    expect(r.bankrupt).toBe(true)
    expect(r.emergencyLoan).toBe(0)
    expect(r.status).toEqual({ kind: 'lost', reason: 'bankrupt' })
  })
  it('信用額度用「上次結算被動收入」：400 → 額度 13200，同局面不破產', () => {
    const r = settle(
      nurse({ turn: 9, cash: 0, expenseDelta: 2000, loans: [{ principal: 12000, rateBp: 150 }], lastSettledPassive: 400 }),
    )
    expect(r.bankrupt).toBe(false)
    expect(r.emergencyLoan).toBe(1000)
    expect(r.cashAfter).toBe(-780 + 1000)
  })
  it('邊界：貸款合計「剛好等於」額度仍可借；多 1 元就破產', () => {
    // 11000@150 → 利息 165 → 總支出 4765 → 現金 −765 → 需借 1000 → 合計 12000 = 額度 → 可借
    const ok = settle(nurse({ turn: 9, cash: 0, expenseDelta: 2000, loans: [{ principal: 11000, rateBp: 150 }] }))
    expect(ok.interest).toBe(165)
    expect(ok.bankrupt).toBe(false)
    // 11001@150 → 利息 166（165.015 進位）→ 現金 −766 → 11001+1000 = 12001 > 12000 → 破產
    const bad = settle(nurse({ turn: 9, cash: 0, expenseDelta: 2000, loans: [{ principal: 11001, rateBp: 150 }] }))
    expect(bad.interest).toBe(166)
    expect(bad.bankrupt).toBe(true)
  })

  it('優先順序：破產 > 勝利（流程圖 GD L35）', () => {
    // 本應達標（連勝 1→2），但現金 −16000 且額度只有 12000 → bankrupt，不得判勝
    const r = settle(nurse({ turn: 10, cash: -20000, board: eqBoard, expenseDelta: -450, winStreak: 1 }))
    expect(r.winConditionMet).toBe(false)
    expect(r.bankrupt).toBe(true)
    expect(r.status).toEqual({ kind: 'lost', reason: 'bankrupt' })
  })

  it('回合上限：第 24 月未勝 → timeout；第 23 月仍進行', () => {
    expect(settle(nurse({ turn: 24 })).status).toEqual({ kind: 'lost', reason: 'timeout' })
    expect(settle(nurse({ turn: 23 })).status).toEqual({ kind: 'playing' })
  })
  it('第 24 月剛好湊滿連續 2 回合 → won，不是 timeout（GD L69「且未勝利」）', () => {
    const r = settle(nurse({ turn: 24, board: eqBoard, expenseDelta: -450, winStreak: 1 }))
    expect(r.status).toEqual({ kind: 'won' })
  })
  it('第 24 月同時破產 → bankrupt，不是 timeout', () => {
    const r = settle(nurse({ turn: 24, cash: 0, expenseDelta: 2000, loans: [{ principal: 12000, rateBp: 150 }] }))
    expect(r.status).toEqual({ kind: 'lost', reason: 'bankrupt' })
  })

  it('B-3：只按結束回合 24 個月，三個職業都不可能勝利，最後 timeout', () => {
    const cases = [
      { id: 'nurse' as const, items: 2600, floor: 1560, finalCash: 3000 + 24 * 1400 },
      { id: 'rider' as const, items: 1800, floor: 1080, finalCash: 1000 + 24 * 800 },
      { id: 'engineer' as const, items: 3400, floor: 2040, finalCash: 3000 + 24 * 2200 },
    ]
    for (const k of cases) {
      const p = PROFESSIONS[k.id]
      let cash: number = p.startingCash
      let streak = 0
      let last = { kind: 'playing' } as ReturnType<typeof settle>['status']
      for (let turn = 1; turn <= SPEC.maxTurns; turn++) {
        const r = settle({
          turn,
          cash,
          salary: p.salary,
          expenseItemsTotal: k.items,
          expenseDelta: 0,
          expenseFloor: k.floor,
          loans: [],
          board: [],
          cycle: 'stable',
          digitalPct: p.digitalPct,
          lastSettledPassive: 0,
          eventCash: 0,
          winStreak: streak,
        })
        cash = r.cashAfter
        streak = r.winStreak
        last = r.status
        expect(r.status.kind, `${k.id} turn ${turn}`).not.toBe('won')
        expect(r.winConditionMet).toBe(false)
      }
      expect(cash).toBe(k.finalCash)
      expect(last).toEqual({ kind: 'lost', reason: 'timeout' })
    }
  })
})

// ---------------------------------------------------------------------------
// 漂移偵測：oracle 內的卡片 / 職業 / 常數表必須與 docs/BALANCE.md 一致
// ---------------------------------------------------------------------------
describe('oracle：資料表與 docs/BALANCE.md 一致（偵測文件漂移）', () => {
  const doc = readFileSync(new URL('../../docs/BALANCE.md', import.meta.url), 'utf8')
  const num = (s: string): number => Number(s.replace(/[,，\s]/g, ''))
  const TAGS: Record<string, string> = { 房產: 'property', 市場: 'market', 實體: 'physical', 數位: 'digital', 節流: 'frugal' }

  it('20 張機會卡的 tier / 價格 / 頭期 / 月現金流', () => {
    const rows = doc.split('\n').filter((l) => /^\| [HMBDF]\d \|/.test(l))
    expect(rows).toHaveLength(20)
    for (const line of rows) {
      const cells = line.split('|').map((x) => x.trim())
      const [, id, , tag, tier, price, down, cf] = cells
      const spec = CARDS[id]
      expect(spec, `oracle 缺少 ${id}`).toBeDefined()
      expect(spec.tag, id).toBe(TAGS[tag])
      expect(spec.tier, id).toBe(num(tier))
      expect(spec.price, id).toBe(num(price))
      expect(spec.downPct, id).toBe(num(down.replace('%', '')))
      expect(spec.cashflow, id).toBe(num(cf))
    }
  })

  it('3 個職業的月薪、月支出總額、起始現金', () => {
    const map = { 護理師: 'nurse', 外送騎士: 'rider', 工程師: 'engineer' } as const
    for (const [zh, id] of Object.entries(map)) {
      const line = doc.split('\n').find((l) => l.startsWith(`| ${zh} |`))
      expect(line, zh).toBeDefined()
      const cells = line!.split('|').map((x) => x.trim())
      const p = PROFESSIONS[id as keyof typeof PROFESSIONS]
      expect(p.salary, zh).toBe(num(cells[2]))
      expect(p.expenseItems.reduce((a, b) => a + b, 0), zh).toBe(num(cells[3].split('（')[0]))
      expect(p.startingCash, zh).toBe(num(cells[4]))
    }
  })

  it('景氣係數與全域常數', () => {
    expect(CYCLES).toEqual({
      stable: { buyPct: 100, sellPct: 100 },
      boom: { buyPct: 110, sellPct: 110 },
      recession: { buyPct: 85, sellPct: 80 },
    })
    expect(doc).toMatch(/\| maxTurns \| 24 \|/)
    expect(doc).toMatch(/\| winStreakRequired \| 2 \|/)
    expect(doc).toMatch(/\| boardSlots \| 5 \|/)
    expect(doc).toMatch(/\| marketOffers \| 3 \|/)
    expect(doc).toMatch(/\| rerollCost \| 200，同月每次 \+200/)
    expect(doc).toMatch(/資產貸款月利率 \| 50 bp/)
    expect(doc).toMatch(/月利率 150 bp/)
    expect(doc).toMatch(/月利率 300 bp/)
    expect(doc).toMatch(/3 × 薪資 \+ 3 × 上次結算被動收入/)
    expect(SPEC.maxTurns).toBe(24)
    expect(SPEC.winStreakRequired).toBe(2)
    expect(SPEC.boardSlots).toBe(5)
    expect(SPEC.marketOffers).toBe(3)
  })
})
