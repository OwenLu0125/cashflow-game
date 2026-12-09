/**
 * 引擎契約測試（黑箱）：只經由 src/engine/index.ts 公開入口，期望值全部來自 oracle.ts（依規格手寫）。
 * 情境以公開的可序列化 GameState 複製後修改構造（見 qa-harness.ts craft），不取用引擎內部函式。
 */
import { beforeAll, describe, expect, it } from 'vitest'
import {
  CARDS,
  PROFESSIONS,
  assetLoanPrincipal,
  baselinePassive,
  boardPassive,
  creditLimit,
  downPayment,
  e12Tax,
  expenseFloor,
  liquidationNetWorth,
  rerollCost,
  saleProceeds,
  sellPrice,
  settle,
  sumOf,
  totalInterest,
  type Cycle,
} from './oracle.ts'
import {
  addAsset,
  addPersonalLoan,
  cardOf,
  clone,
  craft,
  loadEngine,
  midGameBase,
  must,
  oracleNetWorthOf,
  totalDebt,
  type QaAction,
  type QaEngine,
  type QaState,
} from './qa-harness.ts'

let E: QaEngine
beforeAll(async () => {
  E = await loadEngine()
})

const CYCLES: Cycle[] = ['stable', 'boom', 'recession']
const endTurn = (s: QaState): QaAction => ({ type: 'END_TURN', turn: s.turn })

describe('公開 API 表面（README）', () => {
  it('匯出 createGame / newGame / dispatch / step / createGameStore 與 README 列出的所有 selectors', () => {
    const names = [
      'createGame', 'newGame', 'dispatch', 'step', 'createGameStore',
      'passiveBreakdown', 'passiveIncome', 'baselinePassiveIncome', 'expenses', 'interest', 'totalExpense',
      'totalDebt', 'creditLimit', 'availableCredit', 'maxBorrow', 'canBorrow', 'buyPricing', 'salePrice',
      'saleProceeds', 'netWorth', 'escapeProgress', 'isWinConditionMet', 'previewSettlement', 'previewBuy',
      'rerollCost', 'availableActions', 'winStreak', 'isGameOver', 'cardDef',
    ]
    for (const n of names) expect(typeof E.mod[n], n).toBe('function')
  })
})

describe('新局（BALANCE §1、§5；GAME_DESIGN §0）', () => {
  for (const id of ['nurse', 'rider', 'engineer'] as const) {
    it(`${id}：起始數值與 BALANCE.md 一致`, () => {
      const s = E.createGame('qa-new', { professionId: id })
      const p = PROFESSIONS[id]
      expect(s.turn).toBe(1)
      expect(s.maxTurns).toBe(24)
      expect(s.phase).toBe('action') // 第 1 月無事件
      expect(s.status).toEqual({ kind: 'playing' })
      expect(s.salary).toBe(p.salary)
      expect(s.cash).toBe(p.startingCash)
      expect(sumOf(s.expenseItems.map((e) => e.amount))).toBe(sumOf(p.expenseItems))
      expect(s.expenseFloor).toBe(expenseFloor(sumOf(p.expenseItems)))
      expect(s.profession.digitalCashflowPct).toBe(p.digitalPct)
      expect(s.board).toEqual([])
      expect(s.loans).toEqual([])
      expect(s.boardSlots).toBe(5)
      expect(s.winStreak).toBe(0)
      expect(s.cycle.current).toBe('stable') // 第 1 月固定平穩（BAL L56）
      expect(s.event).toBeNull()
    })
  }

  it('第 1 月固定市場 F2 / B5 / M1（BAL L108）', () => {
    for (const id of ['nurse', 'rider', 'engineer']) {
      expect(E.createGame('qa-new', { professionId: id }).market.offers).toEqual(['F2', 'B5', 'M1'])
    }
  })

  it('同種子 → 完全相同；狀態可 JSON 來回而不變（存檔）', () => {
    const a = E.createGame('qa-same', { professionId: 'nurse' })
    const b = E.createGame('qa-same', { professionId: 'nurse' })
    expect(a).toEqual(b)
    expect(JSON.parse(JSON.stringify(a))).toEqual(a)
  })

  it('數字種子與字串種子皆可用', () => {
    expect(E.createGame(42, { professionId: 'rider' }).turn).toBe(1)
    expect(E.createGame('42', { professionId: 'rider' }).turn).toBe(1)
  })

  it('存檔後讀回再玩，與不存檔結果一致（讀檔不改變後續）', () => {
    let a = E.createGame('qa-save', { professionId: 'nurse' })
    let b = JSON.parse(JSON.stringify(a)) as QaState
    for (let i = 0; i < 6; i++) {
      for (const act of [endTurn(a)]) {
        a = E.dispatch(a, act).state
        b = E.dispatch(b, act).state
        if (a.phase === 'event') {
          const ev: QaAction = { type: 'RESOLVE_EVENT', turn: a.turn, optionId: E.eventOptionIds(a)[0] }
          a = must(E, a, ev)
          b = must(E, b, ev)
        }
      }
      b = JSON.parse(JSON.stringify(b)) as QaState
      expect(b).toEqual(a)
    }
  })
})

describe('錯誤處理與輸入驗證（B-5：負值、小數、非法型別）', () => {
  let base: QaState
  beforeAll(() => {
    base = midGameBase(E, 'nurse')
    base.cash = 50_000
    addAsset(base, 'H1', { boughtTurn: 3, withLoan: true })
  })

  it('過期回合 → WRONG_TURN；錯誤階段 → WRONG_PHASE；未知動作 → INVALID_ACTION；狀態為同一參照', () => {
    const r1 = E.dispatch(base, { type: 'REROLL_MARKET', turn: base.turn - 1 })
    expect(r1.error?.code).toBe('WRONG_TURN')
    expect(r1.state).toBe(base)
    const r2 = E.dispatch(base, { type: 'RESOLVE_EVENT', turn: base.turn, optionId: 'A' })
    expect(r2.error?.code).toBe('WRONG_PHASE')
    expect(r2.state).toBe(base)
    const r3 = E.dispatch(base, { type: 'MINT_MONEY', turn: base.turn })
    expect(r3.error?.code).toBe('INVALID_ACTION')
    expect(r3.state).toBe(base)
    const r4 = E.dispatch(base, null as unknown as QaAction)
    expect(r4.error?.code).toBe('INVALID_ACTION')
  })

  const bad: [string, (s: QaState) => QaAction][] = [
    ['TAKE_LOAN 負數', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: -1000 })],
    ['TAKE_LOAN 0', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: 0 })],
    ['TAKE_LOAN 小數', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: 1000.5 })],
    ['TAKE_LOAN 非 1000 倍數', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: 1500 })],
    ['TAKE_LOAN NaN', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: NaN })],
    ['TAKE_LOAN Infinity', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: Infinity })],
    ['TAKE_LOAN 字串', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: '1000' as unknown as number })],
    ['TAKE_LOAN 超大數', (s) => ({ type: 'TAKE_LOAN', turn: s.turn, amount: 1e15 })],
    ['REPAY_LOAN 負數', (s) => ({ type: 'REPAY_LOAN', turn: s.turn, loanId: s.loans[0].id, amount: -1 })],
    ['REPAY_LOAN 未知 id', (s) => ({ type: 'REPAY_LOAN', turn: s.turn, loanId: 'nope', amount: 1000 })],
    ['REPAY_LOAN 資產貸款', (s) => ({ type: 'REPAY_LOAN', turn: s.turn, loanId: s.loans[0].id, amount: 1000 })],
    ['BUY_OFFER 負索引', (s) => ({ type: 'BUY_OFFER', turn: s.turn, offerIndex: -1 })],
    ['BUY_OFFER 小數索引', (s) => ({ type: 'BUY_OFFER', turn: s.turn, offerIndex: 0.5 })],
    ['BUY_OFFER 超出範圍', (s) => ({ type: 'BUY_OFFER', turn: s.turn, offerIndex: 99 })],
    ['BUY_OFFER NaN', (s) => ({ type: 'BUY_OFFER', turn: s.turn, offerIndex: NaN })],
    ['SELL_ASSET 未知 uid', (s) => ({ type: 'SELL_ASSET', turn: s.turn, uid: 'nope' })],
    ['MOVE_ASSET 超出範圍', (s) => ({ type: 'MOVE_ASSET', turn: s.turn, uid: s.board[0].uid, toIndex: 9 })],
    ['MOVE_ASSET 負索引', (s) => ({ type: 'MOVE_ASSET', turn: s.turn, uid: s.board[0].uid, toIndex: -1 })],
  ]
  for (const [name, mk] of bad) {
    it(`${name} → 被拒絕且狀態不變`, () => {
      const r = E.dispatch(base, mk(base))
      expect(r.error, name).toBeDefined()
      expect(r.state).toBe(base)
    })
  }
})

describe('買入（GAME_DESIGN L78）：頭期 / 貸款 / 現金對照 oracle', () => {
  for (const cy of CYCLES) {
    it(`所有機會卡於 ${cy}：現金扣頭期、資產貸款 = 成交價 − 頭期、利率 50bp`, () => {
      for (const card of Object.values(CARDS)) {
        if (card.tier === 0) continue
        const s = craft(midGameBase(E, 'nurse'), (x) => {
          x.cash = 500_000
          x.lastSettledPassive = 100_000 // 讓信用額度不成為限制
          x.cycle = { current: cy, next: cy, monthsInState: 3 }
          x.market.offers = [card.id, null, null]
        })
        const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
        expect(r.error, `${card.id}@${cy}`).toBeUndefined()
        const n = r.state
        expect(s.cash - n.cash, `${card.id}@${cy} 頭期`).toBe(downPayment(card, cy))
        const principal = assetLoanPrincipal(card, cy)
        const assetLoans = n.loans.filter((l) => l.kind === 'asset')
        expect(sumOf(assetLoans.map((l) => l.principal)), `${card.id}@${cy} 貸款`).toBe(principal)
        for (const l of assetLoans) expect(l.rateBp).toBe(50)
        expect(n.board).toHaveLength(1)
        expect(n.board[0].cardId).toBe(card.id)
        expect(n.board[0].boughtTurn).toBe(s.turn)
        expect(n.market.offers[0]).toBeNull() // 買走的卡槽空出，不可重複購買
      }
    })
  }

  it('現金不足頭期 → INSUFFICIENT_CASH', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 999 // H3 頭期 1000
      x.lastSettledPassive = 100_000
      x.market.offers = ['H3', null, null]
    })
    const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
    expect(r.error?.code).toBe('INSUFFICIENT_CASH')
    expect(r.state).toBe(s)
  })

  it('剛好等於頭期可買（邊界）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 1000
      x.lastSettledPassive = 100_000
      x.market.offers = ['H3', null, null]
    })
    const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
    expect(r.error).toBeUndefined()
    expect(r.state.cash).toBe(0)
  })

  it('資產板滿 5 格 → BOARD_FULL（GD L80）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 500_000
      x.lastSettledPassive = 100_000
      for (const id of ['B1', 'B2', 'D2', 'D3', 'M5']) addAsset(x, id, { boughtTurn: 2 })
      x.market.offers = ['B5', null, null]
    })
    const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
    expect(r.error?.code).toBe('BOARD_FULL')
    expect(r.state).toBe(s)
  })

  it('節流卡同名只能持有 1 張（GD L81）；其他卡可重複', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 500_000
      addAsset(x, 'F2', { boughtTurn: 2 })
      x.market.offers = ['F2', 'B1', null]
    })
    expect(E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 }).error).toBeDefined()
    const s2 = craft(s, (x) => {
      addAsset(x, 'B1', { boughtTurn: 2 })
      x.market.offers = ['B1', null, null]
    })
    expect(E.dispatch(s2, { type: 'BUY_OFFER', turn: s2.turn, offerIndex: 0 }).error).toBeUndefined()
  })

  it('同一個卡槽買走後不可再買（重複點擊）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 500_000
      x.market.offers = ['B1', null, null]
    })
    const a: QaAction = { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 }
    const r1 = E.dispatch(s, a)
    expect(r1.error).toBeUndefined()
    const r2 = E.dispatch(r1.state, a)
    expect(r2.error).toBeDefined()
    expect(r2.state).toBe(r1.state)
    expect(r1.state.board).toHaveLength(1)
  })

  it('信用額度不足以負擔資產貸款 → CREDIT_LIMIT（額度 1×薪資 + 2×上次被動，貸款合計；BAL §2）', () => {
    // 護理師額度 3000（1×3000 + 2×0）；已借 1000 → 剩 2000；H3 平穩貸款 3000 > 2000
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 500_000
      addPersonalLoan(x, 1_000)
      x.market.offers = ['H3', null, null]
    })
    const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
    expect(r.error?.code).toBe('CREDIT_LIMIT')
    // 沒有其他貸款 → 剩 3000 剛好夠 → 可買（貸款合計 == 額度）
    const s2 = craft(s, (x) => {
      x.loans = []
    })
    expect(E.dispatch(s2, { type: 'BUY_OFFER', turn: s2.turn, offerIndex: 0 }).error).toBeUndefined()
  })
})

describe('捨入方向（自訂 config：公開的 config 參數 + DEFAULT_CONFIG）', () => {
  // 目前所有真實卡價相乘後都剛好整除，捨入方向在預設設定下測不出來；用奇數價格的合成卡強迫它出現。
  it('頭期 ceil、成交價 floor、售價 floor、貸款利息 ceil（價格 1001、頭期 25%、衰退）', () => {
    const cfg = structuredClone(E.mod.DEFAULT_CONFIG) as { cards: Record<string, unknown>[] }
    cfg.cards.push({ id: 'QX', name: 'QA 合成卡', tag: 'property', tier: 0, price: 1001, downPaymentPct: 25, cashflow: 10 })
    const base = E.createGame('qa-round', { professionId: 'nurse', config: cfg } as never)
    const s = craft(base, (x) => {
      x.turn = 5
      x.lastSettledTurn = 4
      x.cash = 100_000
      x.lastSettledPassive = 100_000
      x.cycle = { current: 'recession', next: 'recession', monthsInState: 3 }
      x.market.offers = ['QX', null, null]
    })
    const spec = { id: 'QX', tag: 'property', tier: 0, price: 1001, downPct: 25, cashflow: 10 } as const
    const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 }, cfg)
    expect(r.error).toBeUndefined()
    expect(s.cash - r.state.cash).toBe(downPayment(spec, 'recession')) // 213（212.7125 進位）
    expect(r.state.loans[0].principal).toBe(assetLoanPrincipal(spec, 'recession')) // 637
    expect(totalInterest(r.state.loans)).toBe(4) // 637×50bp = 3.185 → 4
    // 隔月賣出（衰退）：floor(1001×75%×80%) = 600.6 → 600；扣貸款 637 → −37
    const later = craft(r.state, (x) => {
      x.turn = 6
      x.lastSettledTurn = 5
    })
    const sold = E.dispatch(later, { type: 'SELL_ASSET', turn: 6, uid: later.board[0].uid }, cfg)
    expect(sold.error).toBeUndefined()
    expect(sold.state.cash - later.cash).toBe(saleProceeds(spec, 'recession', 637))
    expect(sold.state.cash - later.cash).toBe(-37)
  })
})

describe('賣出（GAME_DESIGN L79）', () => {
  it('購入當月不可賣', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      addAsset(x, 'H1', { boughtTurn: x.turn, withLoan: true })
    })
    const r = E.dispatch(s, { type: 'SELL_ASSET', turn: s.turn, uid: s.board[0].uid })
    expect(r.error).toBeDefined()
    expect(r.state).toBe(s)
  })

  for (const cy of CYCLES) {
    it(`之後的月份於 ${cy} 賣出：售價 floor(原價×75%×係數) − 貸款 入帳，貸款消失`, () => {
      for (const id of ['H3', 'H1', 'H4', 'M5', 'B3', 'M1']) {
        const spec = cardOf(id)
        const s = craft(midGameBase(E, 'nurse'), (x) => {
          x.cash = 100_000
          x.cycle = { current: cy, next: cy, monthsInState: 3 }
          addAsset(x, id, { boughtTurn: 2, withLoan: true })
        })
        const loan = s.loans.reduce((a, l) => a + l.principal, 0)
        const expected = saleProceeds(spec, cy, loan)
        const r = E.dispatch(s, { type: 'SELL_ASSET', turn: s.turn, uid: s.board[0].uid })
        expect(r.error, `${id}@${cy}`).toBeUndefined()
        expect(r.state.cash - s.cash, `${id}@${cy}`).toBe(expected)
        expect(r.state.board).toHaveLength(0)
        expect(r.state.loans).toHaveLength(0)
        expect(sellPrice(spec, cy)).toBe(sellPrice(spec, cy)) // oracle 自洽
      }
    })
  }

  it('餘額為負且現金不足 → 拒絕；現金剛好足夠 → 允許（衰退賣 H3：2400 − 3000 = −600）', () => {
    const mk = (cash: number): QaState =>
      craft(midGameBase(E, 'nurse'), (x) => {
        x.cash = cash
        x.cycle = { current: 'recession', next: 'recession', monthsInState: 3 }
        addAsset(x, 'H3', { boughtTurn: 2, withLoan: true })
      })
    const poor = mk(599)
    expect(E.dispatch(poor, { type: 'SELL_ASSET', turn: poor.turn, uid: poor.board[0].uid }).error).toBeDefined()
    const ok = mk(600)
    const r = E.dispatch(ok, { type: 'SELL_ASSET', turn: ok.turn, uid: ok.board[0].uid })
    expect(r.error).toBeUndefined()
    expect(r.state.cash).toBe(0)
  })
})

describe('貸款與還款（BALANCE L43–44）', () => {
  it('信貸以 1,000 為單位；額度（護理師 3,000）邊界：剛好等於可借，再 1,000 → CREDIT_LIMIT', () => {
    const s = midGameBase(E, 'nurse')
    expect(creditLimit(s.salary, s.lastSettledPassive)).toBe(3_000)
    const r = E.dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: 3_000 })
    expect(r.error).toBeUndefined()
    expect(r.state.cash - s.cash).toBe(3_000)
    const loan = r.state.loans[0]
    expect(loan.kind).toBe('personal')
    expect(loan.rateBp).toBe(150)
    expect(loan.principal).toBe(3_000)
    const r2 = E.dispatch(r.state, { type: 'TAKE_LOAN', turn: s.turn, amount: 1000 })
    expect(r2.error?.code).toBe('CREDIT_LIMIT')
    expect(r2.state).toBe(r.state)
  })

  it('額度隨「上次結算被動收入」上升 2 倍（1×3000 + 2×1000 = 5000）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.lastSettledPassive = 1000
    })
    expect(E.dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: 5_000 }).error).toBeUndefined()
    expect(E.dispatch(s, { type: 'TAKE_LOAN', turn: s.turn, amount: 6_000 }).error?.code).toBe('CREDIT_LIMIT')
  })

  it('借了馬上還：現金與貸款回到原狀（沒有套利）', () => {
    const s = midGameBase(E, 'rider')
    const a = must(E, s, { type: 'TAKE_LOAN', turn: s.turn, amount: 2000 })
    const b = must(E, a, { type: 'REPAY_LOAN', turn: s.turn, loanId: a.loans[0].id, amount: 2000 })
    expect(b.cash).toBe(s.cash)
    expect(b.loans).toEqual([])
  })

  it('還款：現金不足 → 拒絕；超額 → 拒絕；非 1000 倍數的部分還款 → 拒絕；全額還清可', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 1500
      addPersonalLoan(x, 2500)
    })
    const id = s.loans[0].id
    const t = s.turn
    expect(E.dispatch(s, { type: 'REPAY_LOAN', turn: t, loanId: id, amount: 2500 }).error?.code).toBe('INSUFFICIENT_CASH')
    expect(E.dispatch(s, { type: 'REPAY_LOAN', turn: t, loanId: id, amount: 3000 }).error).toBeDefined()
    expect(E.dispatch(s, { type: 'REPAY_LOAN', turn: t, loanId: id, amount: 500 }).error).toBeDefined()
    const ok = E.dispatch(s, { type: 'REPAY_LOAN', turn: t, loanId: id, amount: 1000 })
    expect(ok.error).toBeUndefined()
    expect(ok.state.loans[0].principal).toBe(1500)
    expect(ok.state.cash).toBe(500)
    const rich = craft(s, (x) => {
      x.cash = 5000
    })
    const full = E.dispatch(rich, { type: 'REPAY_LOAN', turn: t, loanId: id, amount: 2500 })
    expect(full.error).toBeUndefined()
    expect(full.state.loans).toEqual([])
  })
})

describe('重抽市場（BALANCE L40）', () => {
  it('同月第 n 次重抽費用 200、400、600；下個月重置', () => {
    let s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 10_000
    })
    for (let n = 0; n < 4; n++) {
      const before = s.cash
      s = must(E, s, { type: 'REROLL_MARKET', turn: s.turn })
      expect(before - s.cash, `第 ${n + 1} 次`).toBe(rerollCost(n))
    }
    expect(s.market.offers).toHaveLength(3)
  })

  it('現金不足 → INSUFFICIENT_CASH', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 199
    })
    expect(E.dispatch(s, { type: 'REROLL_MARKET', turn: s.turn }).error?.code).toBe('INSUFFICIENT_CASH')
  })

  it('結算後新月份重抽費用回到 200', () => {
    let s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 10_000
    })
    s = must(E, s, { type: 'REROLL_MARKET', turn: s.turn })
    s = must(E, s, { type: 'REROLL_MARKET', turn: s.turn })
    s = must(E, s, endTurn(s))
    if (s.phase === 'event') s = must(E, s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: E.eventOptionIds(s)[0] })
    const before = s.cash
    s = must(E, s, { type: 'REROLL_MARKET', turn: s.turn })
    expect(before - s.cash).toBe(200)
  })
})

describe('資產板排序與複利倍率（GAME_DESIGN L72）', () => {
  it('MOVE_ASSET 改變順序會改變被動收入：[M1,M4] vs [M4,M1]（184 vs 182）', () => {
    const passive = E.mod.passiveIncome as (s: QaState) => number
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      addAsset(x, 'M1')
      addAsset(x, 'M4')
    })
    expect(passive(s)).toBe(184) // 140×1320/1000 = 184.8
    const moved = must(E, s, { type: 'MOVE_ASSET', turn: s.turn, uid: s.board[1].uid, toIndex: 0 })
    expect(moved.board.map((a) => a.cardId)).toEqual(['M4', 'M1'])
    expect(passive(moved)).toBe(182) // 140×1300/1000
    expect(moved.cash).toBe(s.cash)
  })
})

describe('selectors 對照 oracle', () => {
  const sel = (n: string): ((...a: unknown[]) => unknown) => E.mod[n] as (...a: unknown[]) => unknown

  it('被動收入 / 基準被動收入 / 總支出 / 信用額度 / 淨值（多種板面 × 景氣 × 職業）', () => {
    const boards = [
      ['H3'], ['M2'], ['M5'], ['M1', 'M4'], ['M4', 'M1'], ['M1', 'F3', 'M4'], ['H5', 'H1', 'H3'],
      ['B5', 'B1'], ['D1', 'D2'], ['D1', 'D3'], ['B1', 'M1', 'B2', 'M4', 'H1'], ['F1', 'F2', 'F3', 'M2', 'H3'],
    ]
    for (const prof of ['nurse', 'rider', 'engineer'] as const) {
      for (const cy of CYCLES) {
        for (const ids of boards) {
          const s = craft(midGameBase(E, prof), (x) => {
            x.cycle = { current: cy, next: cy, monthsInState: 3 }
            x.lastSettledPassive = 777
            for (const id of ids) addAsset(x, id, { boughtTurn: 2, withLoan: true })
            addPersonalLoan(x, 1100)
          })
          const specs = ids.map(cardOf)
          const digitalPct = PROFESSIONS[prof].digitalPct
          const tag = `${prof}/${cy}/${ids.join('+')}`
          expect(sel('passiveIncome')(s), tag).toBe(boardPassive(specs, { cycle: cy, digitalPct }).passive)
          expect(sel('baselinePassiveIncome')(s), tag).toBe(baselinePassive(specs, { digitalPct }))
          const interest = totalInterest(s.loans)
          expect(sel('interest')(s), tag).toBe(interest)
          const reductions = sumOf(specs.map((c) => c.expenseReduction ?? 0))
          const exp = Math.max(s.expenseFloor, sumOf(s.expenseItems.map((e) => e.amount)) - reductions)
          expect(sel('totalExpense')(s), tag).toBe(exp + interest)
          expect(sel('creditLimit')(s), tag).toBe(creditLimit(s.salary, 777))
          expect(sel('netWorth')(s), tag).toBe(oracleNetWorthOf(s, liquidationNetWorth))
        }
      }
    }
  })

  it('previewBuy 與實際買入一致（頭期 / 貸款 / 被動前後）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 100_000
      x.lastSettledPassive = 50_000
      addAsset(x, 'B1', { boughtTurn: 2 })
      x.market.offers = ['B5', 'H4', 'M1']
    })
    const pv = sel('previewBuy')(s, 0) as { downPayment: number; loan: number; passiveBefore: number; passiveAfter: number; enabled: boolean }
    expect(pv.enabled).toBe(true)
    expect(pv.downPayment).toBe(downPayment(cardOf('B5'), 'stable'))
    expect(pv.loan).toBe(0)
    expect(pv.passiveBefore).toBe(360)
    // 買 B5 後：B1 360（B1 沒有協同）+ B5 230 + 50（每張其他實體 +50）= 640
    expect(pv.passiveAfter).toBe(640)
    const bought = must(E, s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 })
    expect(sel('passiveIncome')(bought)).toBe(pv.passiveAfter)
    const pv4 = sel('previewBuy')(s, 1) as { loan: number }
    expect(pv4.loan).toBe(assetLoanPrincipal(cardOf('H4'), 'stable'))
  })

  it('escapeProgress 為 0..1000 的整數千分比，且不超過 1000', () => {
    const s = craft(midGameBase(E, 'rider'), (x) => {
      for (const id of ['H4', 'B7', 'B3', 'H2', 'B2']) addAsset(x, id, { boughtTurn: 2 })
    })
    const p = sel('escapeProgress')(s) as number
    expect(Number.isInteger(p)).toBe(true)
    expect(p).toBeLessThanOrEqual(1000)
    expect(p).toBeGreaterThanOrEqual(0)
    expect(sel('escapeProgress')(midGameBase(E, 'nurse'))).toBe(0)
  })
})

describe('每月結算 vs oracle（GAME_DESIGN §2 步驟 1–9；D-005）', () => {
  /** 以 oracle 重算 END_TURN 前狀態，並與引擎的 lastSettlement / 後續狀態逐欄比對。 */
  function expectSettlementMatchesOracle(pre: QaState, tag: string): QaState {
    const r = E.dispatch(pre, endTurn(pre))
    expect(r.error, tag).toBeUndefined()
    const post = r.state
    const rep = post.lastSettlement!
    const o = settle({
      turn: pre.turn,
      maxTurns: pre.maxTurns,
      cash: pre.cash,
      salary: pre.salary,
      expenseItemsTotal: sumOf(pre.expenseItems.map((e) => e.amount)),
      expenseDelta: (pre as unknown as { expenseDelta: number }).expenseDelta,
      expenseFloor: pre.expenseFloor,
      loans: pre.loans,
      board: pre.board.map((a) => cardOf(a.cardId)),
      cycle: pre.cycle.current,
      digitalPct: pre.profession.digitalCashflowPct,
      lastSettledPassive: pre.lastSettledPassive,
      eventCash: pre.event?.cash ?? 0,
      payout: rep.payout,
      winStreak: pre.winStreak,
    })
    expect(rep.passive, `${tag} passive`).toBe(o.passive)
    expect(rep.baselinePassive, `${tag} baseline`).toBe(o.baselinePassive)
    expect(rep.expenses, `${tag} expenses`).toBe(o.expenses)
    expect(rep.interest, `${tag} interest`).toBe(o.interest)
    expect(rep.totalExpense, `${tag} totalExpense`).toBe(o.totalExpense)
    expect(rep.emergencyLoan, `${tag} emergency`).toBe(o.emergencyLoan)
    expect(rep.cashAfter, `${tag} cashAfter`).toBe(o.cashAfter)
    expect(post.cash, `${tag} state.cash`).toBe(o.cashAfter)
    expect(post.winStreak, `${tag} winStreak`).toBe(o.winStreak)
    expect(rep.winConditionMet, `${tag} met`).toBe(o.winConditionMet)
    if (o.status.kind === 'playing') expect(post.status.kind, tag).toBe('playing')
    else if (o.status.kind === 'won') expect(post.status.kind, tag).toBe('won')
    else {
      expect(post.status.kind, tag).toBe('lost')
      expect(post.status.reason, tag).toBe(o.status.reason)
    }
    return post
  }

  const eqBoard = ['B1', 'B2'] // 基準被動 360+1200 = 1560 = 護理師支出下限（2600−1040）
  const setEq = (x: QaState, delta: number): void => {
    for (const id of eqBoard) addAsset(x, id, { boughtTurn: 2 })
    ;(x as unknown as { expenseDelta: number }).expenseDelta = delta
  }

  it('護理師第 1 月：3400，turn → 2，log 1 筆', () => {
    const s = E.createGame('qa-first', { professionId: 'nurse' })
    const post = expectSettlementMatchesOracle(s, 'first')
    expect(post.cash).toBe(3400)
    expect(post.turn).toBe(2)
    expect(post.log).toHaveLength(1)
  })

  it('邊界：基準被動收入 == 總支出 → 達標並連勝 +1（≥ 而非 >）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => setEq(x, -1040))
    const post = expectSettlementMatchesOracle(s, 'equality')
    expect(post.winStreak).toBe(1)
    expect(post.status.kind).toBe('playing')
  })

  it('連勝 1 → 2 且達標 → won', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      setEq(x, -1040)
      x.winStreak = 1
    })
    const post = expectSettlementMatchesOracle(s, 'won')
    expect(post.status.kind).toBe('won')
    expect(post.phase).toBe('ended')
  })

  it('差 1 元 → 不達標，連勝歸零', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      setEq(x, -1039)
      x.winStreak = 1
    })
    const post = expectSettlementMatchesOracle(s, 'miss-by-1')
    expect(post.winStreak).toBe(0)
    expect(post.status.kind).toBe('playing')
  })

  it('D-005：繁榮的額外收入不計入勝利判定，但現金照收', () => {
    const s = craft(midGameBase(E, 'rider'), (x) => {
      x.cycle = { current: 'boom', next: 'boom', monthsInState: 3 }
      ;(x as unknown as { expenseDelta: number }).expenseDelta = 100 // 支出 1900：基準 1860 < 1900 ≤ 繁榮實收 2010
      for (const id of ['H3', 'B2', 'B1']) addAsset(x, id, { boughtTurn: 2 })
      x.winStreak = 1
    })
    const post = expectSettlementMatchesOracle(s, 'boom-baseline')
    expect(post.lastSettlement!.passive).toBe(2010)
    expect(post.lastSettlement!.baselinePassive).toBe(1860)
    expect(post.status.kind).toBe('playing')
    expect(post.winStreak).toBe(0)
  })

  it('D-005：衰退減收不影響達標', () => {
    const s = craft(midGameBase(E, 'rider'), (x) => {
      x.cycle = { current: 'recession', next: 'recession', monthsInState: 3 }
      ;(x as unknown as { expenseDelta: number }).expenseDelta = 100 // 支出 1900：基準 2150 ≥ 1900 > 衰退實收 1855
      for (const id of ['M2', 'B2', 'B1']) addAsset(x, id, { boughtTurn: 2 })
    })
    const post = expectSettlementMatchesOracle(s, 'recession-baseline')
    expect(post.winStreak).toBe(1)
  })

  it('利息計入總支出並影響達標（70000@50 → 利息 350 剛好達標；70001 → 351 不達標；基準 2150、支出 1800）', () => {
    const mk = (principal: number): QaState =>
      craft(midGameBase(E, 'rider'), (x) => {
        ;(x as unknown as { expenseDelta: number }).expenseDelta = 0
        for (const id of ['M2', 'B2', 'B1']) addAsset(x, id, { boughtTurn: 2 })
        addPersonalLoan(x, principal, 50)
        x.lastSettledPassive = 100_000
      })
    expect(expectSettlementMatchesOracle(mk(70_000), 'int-eq').winStreak).toBe(1)
    expect(expectSettlementMatchesOracle(mk(70_001), 'int-miss').winStreak).toBe(0)
  })

  it('緊急信貸：現金 < 0 且額度夠 → 以 1000 為單位自動借（利率 800bp）', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 100
      ;(x as unknown as { expenseDelta: number }).expenseDelta = 2000
    })
    const post = expectSettlementMatchesOracle(s, 'emergency')
    expect(post.cash).toBe(500) // 100 + 3000 − 4600 = −1500 → 借 2000
    const em = post.loans.find((l) => l.kind === 'emergency')
    expect(em?.principal).toBe(2000)
    expect(em?.rateBp).toBe(800)
  })

  const brokeBase = (x: QaState, principal: number, lastPassive: number): void => {
    x.cash = 0
    ;(x as unknown as { expenseDelta: number }).expenseDelta = 2000
    addPersonalLoan(x, principal)
    x.lastSettledPassive = lastPassive
  }

  it('破產：現金 < 0 且信用額度不足 → lost/bankrupt', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => brokeBase(x, 3_000, 0))
    const post = expectSettlementMatchesOracle(s, 'bankrupt')
    expect(post.status).toMatchObject({ kind: 'lost', reason: 'bankrupt' })
    expect(post.phase).toBe('ended')
  })

  it('信用額度用「上次結算被動收入」：400 → 額度 3800；1800 + 緊急 2000 = 3800 不破產', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => brokeBase(x, 1_800, 400))
    const post = expectSettlementMatchesOracle(s, 'credit-by-last-passive')
    expect(post.status.kind).toBe('playing')
  })

  it('邊界：貸款合計剛好等於額度仍可借；多 1 元就破產', () => {
    const ok = craft(midGameBase(E, 'nurse'), (x) => brokeBase(x, 1_000, 0))
    expect(expectSettlementMatchesOracle(ok, 'limit-eq').status.kind).toBe('playing')
    const bad = craft(midGameBase(E, 'nurse'), (x) => brokeBase(x, 1_001, 0))
    expect(expectSettlementMatchesOracle(bad, 'limit+1').status).toMatchObject({ kind: 'lost', reason: 'bankrupt' })
  })

  it('優先順序：破產 > 勝利', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      setEq(x, -1040)
      x.cash = -20_000
      x.winStreak = 1
    })
    const post = expectSettlementMatchesOracle(s, 'bankrupt-over-win')
    expect(post.status).toMatchObject({ kind: 'lost', reason: 'bankrupt' })
  })

  it('第 24 月未勝 → lost/timeout；第 23 月仍在進行', () => {
    const s24 = craft(midGameBase(E, 'nurse', 24))
    expect(expectSettlementMatchesOracle(s24, 'timeout').status).toMatchObject({ kind: 'lost', reason: 'timeout' })
    const s23 = craft(midGameBase(E, 'nurse', 23))
    expect(expectSettlementMatchesOracle(s23, 'turn23').status.kind).toBe('playing')
  })

  it('第 24 月剛好湊滿連續 2 回合 → won（不是 timeout）；第 24 月同時破產 → bankrupt', () => {
    const w = craft(midGameBase(E, 'nurse', 24), (x) => {
      setEq(x, -1040)
      x.winStreak = 1
    })
    expect(expectSettlementMatchesOracle(w, 'won-on-24').status.kind).toBe('won')
    const b = craft(midGameBase(E, 'nurse', 24), (x) => brokeBase(x, 3_000, 0))
    expect(expectSettlementMatchesOracle(b, 'bankrupt-on-24').status).toMatchObject({ kind: 'lost', reason: 'bankrupt' })
  })

  it('工程師數位卡 +25%（floor）反映在實際結算', () => {
    const s = craft(midGameBase(E, 'engineer'), (x) => {
      addAsset(x, 'D1', { boughtTurn: 2 })
      addAsset(x, 'D2', { boughtTurn: 2 })
    })
    const post = expectSettlementMatchesOracle(s, 'engineer-digital')
    expect(post.lastSettlement!.passive).toBe(912) // D1 (140+70)×1.25=262 + D2 520×1.25=650
  })

  it('事件數字：E12 稅務 = −floor(上次被動×10%)；E01 = +2000（固定）（以真實引擎抽到事件為準）', () => {
    // 從真實遊戲抽樣：任何出現的 E01 / E12 事件現金值需符合 BALANCE §4
    let seen01 = 0
    let seen12 = 0
    for (let seed = 0; seed < 400 && (seen01 < 2 || seen12 < 1); seed++) {
      let s = E.createGame(`qa-ev-${seed}`, { professionId: 'nurse' })
      // 給一點被動收入讓 E12 條件（被動 ≥ 2000）有機會成立
      s = craft(s, (x) => {
        x.lastSettledPassive = 2500
      })
      for (let i = 0; i < 12 && s.status.kind === 'playing'; i++) {
        const r = E.dispatch(s, endTurn(s))
        if (r.error) break
        s = r.state
        if (s.event?.eventId === 'E01') {
          expect(s.event.cash).toBe(2000)
          seen01++
        }
        if (s.event?.eventId === 'E12') {
          expect(s.event.cash).toBe(e12Tax(s.lastSettledPassive))
          seen12++
        }
        if (s.phase === 'event') s = must(E, s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: E.eventOptionIds(s)[1] ?? E.eventOptionIds(s)[0] })
      }
    }
    expect(seen01).toBeGreaterThan(0)
  })
})

describe('遊戲結束後 / 冪等', () => {
  it('勝利或失敗後任何動作 → GAME_OVER 且狀態不變', () => {
    const won = must(E, craft(midGameBase(E, 'nurse'), (x) => {
      for (const id of ['B1', 'B2', 'B3']) addAsset(x, id, { boughtTurn: 2 })
      ;(x as unknown as { expenseDelta: number }).expenseDelta = -450
      x.winStreak = 1
    }), { type: 'END_TURN', turn: 10 })
    expect(won.status.kind).toBe('won')
    for (const a of [
      { type: 'END_TURN', turn: won.turn },
      { type: 'REROLL_MARKET', turn: won.turn },
      { type: 'TAKE_LOAN', turn: won.turn, amount: 1000 },
    ] as QaAction[]) {
      const r = E.dispatch(won, a)
      expect(r.error?.code).toBe('GAME_OVER')
      expect(r.state).toBe(won)
    }
  })

  it('END_TURN 連按：第二次（同回合號）被拒，不會重複入帳', () => {
    const s = E.createGame('qa-dbl', { professionId: 'nurse' })
    const a = endTurn(s)
    const r1 = E.dispatch(s, a)
    const r2 = E.dispatch(r1.state, a)
    expect(r2.error).toBeDefined()
    expect(r2.state).toBe(r1.state)
    expect(r1.state.log).toHaveLength(1)
    expect(r1.state.cash).toBe(3400)
  })

  it('同一個 requestId 在同回合重送 → DUPLICATE_REQUEST；跨回合可再用', () => {
    const s = craft(midGameBase(E, 'nurse'), (x) => {
      x.cash = 10_000
    })
    const a: QaAction = { type: 'REROLL_MARKET', turn: s.turn, requestId: 'req-1' }
    const r1 = E.dispatch(s, a)
    expect(r1.error).toBeUndefined()
    const r2 = E.dispatch(r1.state, a)
    expect(r2.error?.code).toBe('DUPLICATE_REQUEST')
    expect(r2.state).toBe(r1.state)
    expect(r2.state.cash).toBe(r1.state.cash)
  })

  it('存檔／讀檔後的狀態仍能被引擎接受並得到相同結果', () => {
    const s = craft(midGameBase(E, 'rider'), (x) => {
      addAsset(x, 'H1', { boughtTurn: 3, withLoan: true })
      addPersonalLoan(x, 2000)
    })
    const loaded = JSON.parse(JSON.stringify(s)) as QaState
    const a = E.dispatch(s, endTurn(s)).state
    const b = E.dispatch(loaded, endTurn(loaded)).state
    expect(b).toEqual(a)
    expect(totalDebt(a)).toBeGreaterThan(0)
    expect(clone(a)).toEqual(a)
  })
})

describe('B-7（D-006）：引擎設定中的單一事件上限', () => {
  type Eff = { type: string; amount?: number; payouts?: number[]; cost?: number }
  type Ev = { id: string; effects?: Eff[]; options?: { effects: Eff[] }[] }
  it('一次性毛額收益 ≤ 最低月薪職業的月薪；永久支出變動 ≤ +200', () => {
    const cfg = E.mod.DEFAULT_CONFIG as { professions: { salary: number }[]; events: Ev[] }
    const minSalary = Math.min(...cfg.professions.map((p) => p.salary))
    expect(minSalary).toBe(2350) // BALANCE §1（PR #10 @ 8b2f15c）
    let maxGain = 0
    for (const ev of cfg.events) {
      const effects = [...(ev.effects ?? []), ...(ev.options ?? []).flatMap((o) => o.effects)]
      for (const f of effects) {
        if (f.type === 'cash' && (f.amount ?? 0) > 0) maxGain = Math.max(maxGain, f.amount!)
        if (f.type === 'gamble') maxGain = Math.max(maxGain, ...(f.payouts ?? [])) // 毛額：不扣投入
        if (f.type === 'expensePermanent') expect(f.amount ?? 0, `${ev.id} 永久支出`).toBeLessThanOrEqual(200)
      }
    }
    expect(maxGain).toBeGreaterThan(0)
    expect(maxGain, '最大一次性毛額收益').toBeLessThanOrEqual(minSalary)
  })
})
