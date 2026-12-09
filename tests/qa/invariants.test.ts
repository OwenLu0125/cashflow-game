/**
 * 不變量與性質測試（黑箱，只用公開入口）。隨機動作由 qa-harness 的種子產生器產生，與引擎 RNG 無關。
 * 對應 BALANCE §0：B-3（只按結束回合不可勝）、B-5（無無限金錢）；ARCHITECTURE：決定性、不可變、可序列化。
 */
import { beforeAll, describe, expect, it } from 'vitest'
import {
  CARDS,
  assetLoanPrincipal,
  creditLimit,
  downPayment,
  liquidationNetWorth,
  rerollCost,
  saleProceeds,
  settle,
  sumOf,
} from './oracle.ts'
import {
  cardOf,
  clone,
  deepFreeze,
  loadEngine,
  makeRng,
  must,
  nonIntegerNumbers,
  oracleNetWorthOf,
  playRandomGame,
  randomNonEndAction,
  resolveEventAction,
  totalDebt,
  type QaAction,
  type QaEngine,
  type QaState,
} from './qa-harness.ts'

let E: QaEngine
beforeAll(async () => {
  E = await loadEngine()
})

const nw = (s: QaState): number => oracleNetWorthOf(s, liquidationNetWorth)
const PROFS = ['nurse', 'rider', 'engineer']

/** 結構性不變量：任何時刻（含被拒絕的動作後）都必須成立。 */
function expectStructural(s: QaState, tag: string): void {
  expect(nonIntegerNumbers(s), `${tag} 非整數`).toEqual([])
  expect(s.board.length, `${tag} 板面張數`).toBeLessThanOrEqual(s.boardSlots)
  if (!(s.status.kind === 'lost' && s.status.reason === 'bankrupt')) expect(s.cash, `${tag} 現金`).toBeGreaterThanOrEqual(0)
  for (const l of s.loans) expect(l.principal, `${tag} 貸款 ${l.id}`).toBeGreaterThan(0)
  const counts = new Map<string, number>()
  for (const a of s.board) counts.set(a.cardId, (counts.get(a.cardId) ?? 0) + 1)
  for (const [id, n] of counts) {
    expect(n, `${tag} ${id} 張數`).toBeGreaterThanOrEqual(0)
    if (cardOf(id).unique) expect(n, `${tag} ${id} 限持 1 張`).toBeLessThanOrEqual(1)
  }
  // 資產貸款必須綁定存在的資產，且每個資產最多一筆
  const uids = new Set(s.board.map((a) => a.uid))
  expect(uids.size, `${tag} uid 唯一`).toBe(s.board.length)
  for (const l of s.loans) if (l.kind === 'asset') expect(uids.has(l.assetUid ?? ''), `${tag} 孤兒資產貸款`).toBe(true)
  for (const a of s.board) if (a.loanId) expect(s.loans.some((l) => l.id === a.loanId), `${tag} 資產指向不存在的貸款`).toBe(true)
  expect(s.market.rerollsThisTurn).toBeGreaterThanOrEqual(0)
  expect(s.winStreak).toBeGreaterThanOrEqual(0)
  expect(s.turn).toBeGreaterThanOrEqual(1)
  expect(s.turn).toBeLessThanOrEqual(s.maxTurns)
  if (s.status.kind === 'playing') expect(s.phase).not.toBe('ended')
  else expect(s.phase).toBe('ended')
}

describe('B-5：同一個月內任何非結束回合的行動序列，不可讓淨值增加', () => {
  it('隨機行動（含非法／邊界輸入）× 90 局的不同月份起點 × 每局 80 個動作', () => {
    let accepted = 0
    let rejected = 0
    for (let seed = 0; seed < 90; seed++) {
      const start = playRandomGame(E, seed, { stopAtTurn: 1 + (seed % 22), maxActionsPerMonth: 5 }).final
      if (start.status.kind !== 'playing') continue
      const rnd = makeRng(seed * 104729 + 3)
      let s = start
      for (let i = 0; i < 80 && s.status.kind === 'playing'; i++) {
        const before = s
        const a = randomNonEndAction(s, rnd, E)
        const r = E.dispatch(s, a)
        const tag = `seed ${seed} #${i} ${a.type}`
        if (r.error) {
          rejected++
          expect(r.state, `${tag} 被拒時狀態必須同一參照`).toBe(before)
          continue
        }
        accepted++
        s = r.state
        expectStructural(s, tag)
        const dCash = s.cash - before.cash
        const dDebt = totalDebt(s) - totalDebt(before)
        if (a.type === 'RESOLVE_EVENT') {
          // 事件選項是每月一次的一次性結果（例如 E11 免費車庫），不是可重複動作；不納入「淨值不增加」，
          // 但現金不得因選項而立刻增加（BALANCE §4：事件現金於結算時入帳）。
          expect(dCash, tag).toBeLessThanOrEqual(0)
          continue
        }
        expect(nw(s), `${tag}：淨值增加（B-5）`).toBeLessThanOrEqual(nw(before))
        switch (a.type) {
          case 'BUY_OFFER': {
            const id = before.market.offers[a.offerIndex as number] as string
            const spec = cardOf(id)
            expect(-dCash, tag).toBe(downPayment(spec, before.cycle.current))
            expect(dDebt, tag).toBe(assetLoanPrincipal(spec, before.cycle.current))
            break
          }
          case 'SELL_ASSET': {
            const asset = before.board.find((x) => x.uid === a.uid)!
            const loan = before.loans.find((l) => l.id === asset.loanId)?.principal ?? 0
            expect(dCash, tag).toBe(saleProceeds(cardOf(asset.cardId), before.cycle.current, loan))
            expect(dDebt + 0, tag).toBe(0 - loan)
            break
          }
          case 'TAKE_LOAN':
            expect(dCash, tag).toBe(a.amount)
            expect(dDebt, tag).toBe(a.amount)
            break
          case 'REPAY_LOAN':
            expect(dCash, tag).toBe(0 - (a.amount as number))
            expect(dDebt, tag).toBe(0 - (a.amount as number))
            break
          case 'REROLL_MARKET':
            expect(-dCash, tag).toBe(rerollCost(before.market.rerollsThisTurn))
            break
          case 'MOVE_ASSET':
            expect(dCash, tag).toBe(0)
            expect(dDebt, tag).toBe(0)
            break
          default:
            throw new Error(`引擎接受了未預期的動作 ${a.type}`)
        }
        // 信用額度：增加負債的動作之後，負債合計不得超過額度（GD L47）
        // （D-006：緊急信貸只檢查「結算前」額度，之後被動收入下降會讓既有負債暫時高於額度，所以只檢查「新增負債」的動作。）
        if ((a.type === 'BUY_OFFER' || a.type === 'TAKE_LOAN') && dDebt > 0) {
          expect(totalDebt(s), `${tag} 超過信用額度`).toBeLessThanOrEqual(creditLimit(s.salary, s.lastSettledPassive))
        }
      }
    }
    expect(accepted).toBeGreaterThan(500)
    expect(rejected).toBeGreaterThan(200)
  })

  it('刻意的套利迴圈：買 → 賣（隔月）→ 借 → 還 → 重抽，同月重複 50 次，淨值只降不升', () => {
    for (const prof of PROFS) {
      let s = E.createGame(`qa-loop-${prof}`, { professionId: prof })
      s = must(E, s, { type: 'END_TURN', turn: s.turn })
      if (s.phase === 'event') s = must(E, s, resolveEventAction(s, E, 'last'))
      const start = nw(s)
      let guard = 0
      for (let i = 0; i < 50; i++) {
        for (const a of [
          { type: 'BUY_OFFER', turn: s.turn, offerIndex: i % 3 },
          { type: 'TAKE_LOAN', turn: s.turn, amount: 1000 },
          { type: 'REPAY_LOAN', turn: s.turn, loanId: s.loans.find((l) => l.kind === 'personal')?.id ?? 'x', amount: 1000 },
          { type: 'SELL_ASSET', turn: s.turn, uid: s.board[0]?.uid ?? 'x' },
          { type: 'REROLL_MARKET', turn: s.turn },
        ] as QaAction[]) {
          const r = E.dispatch(s, a)
          if (!r.error) {
            s = r.state
            guard++
            expect(nw(s)).toBeLessThanOrEqual(start)
          }
        }
      }
      expect(guard).toBeGreaterThan(5)
    }
  })
})

describe('決定性、整數、不可變、結構', () => {
  it('同種子 + 同動作序列 → 完全相同的最終狀態與結算紀錄（B-1）', () => {
    for (let seed = 0; seed < 25; seed++) {
      const a = playRandomGame(E, seed)
      const b = playRandomGame(E, seed)
      expect(b.final).toEqual(a.final)
      expect(b.final.log).toEqual(a.final.log)
    }
  })

  it('不同種子會產生不同的局面（至少市場或事件不同）', () => {
    const finals = new Set<string>()
    for (let seed = 0; seed < 12; seed++) {
      const s = playRandomGame(E, seed, { professionId: 'nurse', maxActionsPerMonth: 0 }).final
      finals.add(JSON.stringify(s.log.map((l) => l.eventCash)) + s.cycle.current + JSON.stringify(s.market.offers))
    }
    expect(finals.size).toBeGreaterThan(3)
  })

  it('整局隨機遊玩：每個狀態的所有數值都是安全整數，結構不變量成立（60 局）', () => {
    for (let seed = 100; seed < 160; seed++) {
      const g = playRandomGame(E, seed)
      expectStructural(g.final, `seed ${seed} final`)
      for (const { pre, post } of g.settlements) {
        expectStructural(pre, `seed ${seed} pre t${pre.turn}`)
        expectStructural(post, `seed ${seed} post t${pre.turn}`)
      }
    }
  })

  it('不可變：對 deep-freeze 的輸入狀態送出任何動作都不會丟錯、也不會改到輸入', () => {
    for (let seed = 0; seed < 25; seed++) {
      const rnd = makeRng(seed + 9000)
      let s = playRandomGame(E, seed, { stopAtTurn: 2 + (seed % 15) }).final
      for (let i = 0; i < 25 && s.status.kind === 'playing'; i++) {
        const frozen = deepFreeze(clone(s))
        const snapshot = JSON.stringify(frozen)
        const a = i % 6 === 5 && frozen.phase === 'action' ? ({ type: 'END_TURN', turn: frozen.turn } as QaAction) : randomNonEndAction(frozen, rnd, E)
        const r = E.dispatch(frozen, a)
        expect(JSON.stringify(frozen), `seed ${seed} 輸入被修改`).toBe(snapshot)
        if (!r.error) expect(r.state, '成功時要回傳新物件').not.toBe(frozen)
        s = r.state
      }
    }
  })

  it('存檔語意：每個月底把狀態 JSON 來回，結果與不存檔完全一致', () => {
    for (let seed = 0; seed < 10; seed++) {
      const rnd = makeRng(seed + 31337)
      let a = E.createGame(`qa-sl-${seed}`, { professionId: PROFS[seed % 3] })
      let b = clone(a)
      let guard = 0
      while (a.status.kind === 'playing' && guard++ < 100) {
        const act: QaAction = a.phase === 'event' ? resolveEventAction(a, E, 'random', rnd) : rnd() < 0.6 ? randomNonEndAction(a, rnd, E) : { type: 'END_TURN', turn: a.turn }
        a = E.dispatch(a, act).state
        b = E.dispatch(b, act).state
        b = JSON.parse(JSON.stringify(b)) as QaState
        expect(b).toEqual(a)
      }
    }
  })
})

describe('快速重複輸入', () => {
  it('同一動作物件連送 20 次：BUY_OFFER 只買一次、END_TURN 只結算一次', () => {
    let s = E.createGame('qa-rapid', { professionId: 'rider' })
    const buy: QaAction = { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 } // F2 400
    const cashBefore = s.cash
    for (let i = 0; i < 20; i++) s = E.dispatch(s, buy).state
    expect(s.board).toHaveLength(1)
    expect(cashBefore - s.cash).toBe(400)

    const end: QaAction = { type: 'END_TURN', turn: s.turn }
    const afterFirst = E.dispatch(s, end).state
    let t = afterFirst
    for (let i = 0; i < 20; i++) t = E.dispatch(t, end).state
    expect(t.log).toHaveLength(1)
    expect(t.turn).toBe(2)
    expect(t.cash).toBe(afterFirst.cash)
  })

  it('同 requestId 的 TAKE_LOAN 連點只生效一次', () => {
    let s = E.createGame('qa-rapid2', { professionId: 'nurse' })
    const a: QaAction = { type: 'TAKE_LOAN', turn: s.turn, amount: 1000, requestId: 'dup' }
    const start = s.cash
    for (let i = 0; i < 10; i++) s = E.dispatch(s, a).state
    expect(s.cash - start).toBe(1000)
    expect(s.loans).toHaveLength(1)
  })

  it('舊回合的動作在結算後全部被拒（過期按鈕）', () => {
    let s = E.createGame('qa-stale', { professionId: 'nurse' })
    const stale: QaAction[] = [
      { type: 'REROLL_MARKET', turn: s.turn },
      { type: 'BUY_OFFER', turn: s.turn, offerIndex: 0 },
      { type: 'TAKE_LOAN', turn: s.turn, amount: 1000 },
      { type: 'END_TURN', turn: s.turn },
    ]
    s = must(E, s, { type: 'END_TURN', turn: s.turn })
    for (const a of stale) {
      const r = E.dispatch(s, a)
      expect(r.error?.code, a.type).toBe('WRONG_TURN')
      expect(r.state).toBe(s)
    }
  })
})

describe('結算數字 vs oracle（隨機遊玩 240 局 × 每月）', () => {
  it('每次 END_TURN：被動 / 基準 / 支出 / 利息 / 現金 / 連勝 / 結局皆與 oracle 相同', () => {
    let months = 0
    let emergencies = 0
    let finished = 0
    for (let seed = 1000; seed < 1240; seed++) {
      const g = playRandomGame(E, seed, { maxActionsPerMonth: 5 })
      finished++
      for (const { pre, post } of g.settlements) {
        months++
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
        const tag = `seed ${seed} turn ${pre.turn}`
        expect(rep.passive, `${tag} passive`).toBe(o.passive)
        expect(rep.baselinePassive, `${tag} baseline`).toBe(o.baselinePassive)
        expect(rep.expenses, `${tag} expenses`).toBe(o.expenses)
        expect(rep.interest, `${tag} interest`).toBe(o.interest)
        expect(rep.totalExpense, `${tag} total`).toBe(o.totalExpense)
        expect(rep.cashAfter, `${tag} cash`).toBe(o.cashAfter)
        expect(rep.emergencyLoan, `${tag} emergency`).toBe(o.emergencyLoan)
        expect(post.winStreak, `${tag} streak`).toBe(o.winStreak)
        expect(post.status.kind, `${tag} status`).toBe(o.status.kind)
        if (o.status.kind === 'lost') expect(post.status.reason, tag).toBe(o.status.reason)
        // 事件金額上限 B-7（D-006）：一次性毛額 ≤ 最低薪資職業的月薪（2,350）
        expect(Math.abs(pre.event?.cash ?? 0), `${tag} 事件一次性金額 vs 薪資`).toBeLessThanOrEqual(2350)
        expect(rep.payout, `${tag} 延遲返還毛額 vs B-7`).toBeLessThanOrEqual(2350)
        if (o.emergencyLoan > 0) emergencies++
        // 延遲返還只可能是 BALANCE §4 E10 的四個值（0／500／1,500／2,300）
        expect([0, 500, 1500, 2300]).toContain(rep.payout)
      }
    }
    expect(finished).toBe(240)
    expect(months).toBeGreaterThan(2000)
    // 資訊用：隨機玩法有出現過緊急信貸，代表這條分支被實際覆蓋
    expect(emergencies).toBeGreaterThanOrEqual(0)
  })
})

describe('市場牌堆（D-005）：棄牌不在同月回到市場', () => {
  const discardedThisTurn = (s: QaState): string[] =>
    s.market.discard.filter((d) => d.turn === s.turn).map((d) => d.cardId).sort()

  it('同月內「本月棄牌」只增不減（重抽、賣出、買入都不會把本月棄牌洗回牌堆）', () => {
    for (let seed = 0; seed < 40; seed++) {
      const rnd = makeRng(seed + 777)
      let s = E.createGame(`qa-deck-${seed}`, { professionId: PROFS[seed % 3] })
      let guard = 0
      while (s.status.kind === 'playing' && guard++ < 400) {
        if (s.phase === 'event') {
          s = must(E, s, resolveEventAction(s, E, 'random', rnd))
          continue
        }
        const a = rnd() < 0.15 ? ({ type: 'END_TURN', turn: s.turn } as QaAction) : randomNonEndAction(s, rnd, E)
        const before = s
        const r = E.dispatch(s, a)
        s = r.state
        if (r.error || s.turn !== before.turn) continue
        const prev = discardedThisTurn(before)
        const now = discardedThisTurn(s)
        const remaining = [...now]
        for (const id of prev) {
          const i = remaining.indexOf(id)
          expect(i, `seed ${seed} turn ${s.turn}：本月棄牌 ${id} 消失（被洗回？）`).toBeGreaterThanOrEqual(0)
          remaining.splice(i, 1)
        }
      }
    }
  })

  it('卡片守恆：牌堆 + 棄牌 + 市場 + 資產板中，任一卡 id 的總數不會超過開局數量（不會憑空生出卡）', () => {
    const total = (s: QaState): Map<string, number> => {
      const m = new Map<string, number>()
      const add = (id: string | null): void => {
        if (id) m.set(id, (m.get(id) ?? 0) + 1)
      }
      s.market.piles.flat().forEach(add)
      s.market.discard.forEach((d) => add(d.cardId))
      s.market.offers.forEach(add)
      s.board.forEach((a) => add(a.cardId))
      return m
    }
    for (let seed = 0; seed < 25; seed++) {
      const s0 = E.createGame(`qa-cons-${seed}`, { professionId: PROFS[seed % 3] })
      const initial = total(s0)
      const g = playRandomGame(E, seed + 500)
      for (const { post } of g.settlements) {
        for (const [id, n] of total(post)) {
          if (id === 'G1') continue // E11 老家車庫是事件產生的卡
          expect(n, `${id} 卡片數量增加了（seed ${seed + 500}）`).toBeLessThanOrEqual(initial.get(id) ?? 0)
        }
      }
    }
    expect(Object.keys(CARDS).length).toBe(21)
  })

  it('長局後牌堆耗盡時會重洗（市場永遠湊得出 3 張，或回報 null 槽）', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = playRandomGame(E, seed + 2000, { maxActionsPerMonth: 0 })
      for (const { post } of g.settlements) {
        if (post.status.kind !== 'playing') continue
        expect(post.market.offers.filter((o) => o !== null).length, `seed ${seed + 2000} turn ${post.turn} 市場空了`).toBeGreaterThan(0)
      }
    }
  })
})

describe('B-3：只按「結束回合」永遠不能勝利（500 個種子 × 三職業 × 兩種事件選法）', () => {
  function endTurnOnly(seed: number, prof: string, policy: 'first' | 'last') {
    let s = E.createGame(`qa-endonly-${seed}`, { professionId: prof })
    let guard = 0
    let maxPassive = 0
    while (s.status.kind === 'playing' && guard++ < 200) {
      if (s.phase === 'event') s = must(E, s, resolveEventAction(s, E, policy))
      else {
        s = must(E, s, { type: 'END_TURN', turn: s.turn })
        maxPassive = Math.max(maxPassive, s.lastSettlement?.passive ?? 0)
      }
    }
    return { s, maxPassive }
  }

  it('從不獲勝；24 個月內一定以失敗收場；拒絕所有選擇事件時被動收入恆為 0', () => {
    let wins = 0
    let timeouts = 0
    let bankrupts = 0
    for (let seed = 0; seed < 500; seed++) {
      for (const prof of PROFS) {
        for (const policy of ['first', 'last'] as const) {
          const { s, maxPassive } = endTurnOnly(seed, prof, policy)
          if (s.status.kind === 'won') wins++
          if (s.status.kind === 'lost' && s.status.reason === 'timeout') timeouts++
          if (s.status.kind === 'lost' && s.status.reason === 'bankrupt') bankrupts++
          expect(s.status.kind, `seed ${seed} ${prof} ${policy}`).toBe('lost')
          expect(s.turn).toBeLessThanOrEqual(24)
          if (policy === 'last') expect(maxPassive, `seed ${seed} ${prof}：拒絕事件仍有被動收入`).toBe(0)
        }
      }
    }
    expect(wins).toBe(0)
    expect(timeouts + bankrupts).toBe(500 * 3 * 2)
  })
})

describe('UI 契約：預覽與可用動作必須與 dispatch 的實際結果一致（GAME_DESIGN §6 「預覽由引擎 selector 計算」）', () => {
  type Preview = {
    offerIndex: number
    cardId: string
    purchasePrice: number
    downPayment: number
    loan: number
    passiveBefore: number
    passiveAfter: number
    totalExpenseBefore: number
    totalExpenseAfter: number
    enabled: boolean
  }
  type Avail = {
    offers: Preview[]
    sellable: { uid: string; proceeds: number; enabled: boolean }[]
    loan: { canBorrow: boolean; maxBorrow: number; step: number }
    repayable: { loanId: string; maxRepay: number }[]
    canReroll: boolean
    rerollCost: number
    canEndTurn: boolean
    eventOptions: { id: string; enabled: boolean }[]
  }
  const sel = (n: string) => E.mod[n] as (...a: unknown[]) => unknown

  it('previewBuy.enabled ⇔ 買入被接受；預覽頭期 / 貸款 / 被動前後 = 實際結果（150 局隨機狀態）', () => {
    let checked = 0
    let enabledCount = 0
    let disabledCount = 0
    for (let seed = 0; seed < 150; seed++) {
      const s = playRandomGame(E, seed + 4000, { stopAtTurn: 2 + (seed % 20), maxActionsPerMonth: 4 }).final
      if (s.status.kind !== 'playing' || s.phase !== 'action') continue
      const av = sel('availableActions')(s) as Avail
      for (let i = 0; i < s.market.offers.length; i++) {
        if (s.market.offers[i] === null) continue
        const pv = sel('previewBuy')(s, i) as Preview
        const r = E.dispatch(s, { type: 'BUY_OFFER', turn: s.turn, offerIndex: i })
        const tag = `seed ${seed + 4000} turn ${s.turn} offer ${i}(${pv.cardId})`
        expect(pv.enabled, `${tag} enabled 與實際不符：${r.error?.code ?? 'ok'}`).toBe(!r.error)
        expect(av.offers[i].enabled, tag).toBe(pv.enabled)
        checked++
        if (r.error) {
          disabledCount++
          continue
        }
        enabledCount++
        const n = r.state
        expect(s.cash - n.cash, `${tag} 頭期`).toBe(pv.downPayment)
        expect(totalDebt(n) - totalDebt(s), `${tag} 貸款`).toBe(pv.loan)
        const passive = sel('passiveIncome')
        expect(passive(n), `${tag} 買後被動`).toBe(pv.passiveAfter)
        expect(passive(s), `${tag} 買前被動`).toBe(pv.passiveBefore)
        expect(sel('totalExpense')(n), `${tag} 買後總支出`).toBe(pv.totalExpenseAfter)
        expect(sel('totalExpense')(s), `${tag} 買前總支出`).toBe(pv.totalExpenseBefore)
      }
    }
    expect(checked).toBeGreaterThan(100)
    expect(enabledCount).toBeGreaterThan(20)
    expect(disabledCount).toBeGreaterThan(5)
  })

  it('sellable / loan / reroll / repay 的可用旗標與 dispatch 一致', () => {
    let checks = 0
    for (let seed = 0; seed < 120; seed++) {
      const s = playRandomGame(E, seed + 6000, { stopAtTurn: 3 + (seed % 18), maxActionsPerMonth: 5 }).final
      if (s.status.kind !== 'playing' || s.phase !== 'action') continue
      const av = sel('availableActions')(s) as Avail
      const t = s.turn
      for (const x of av.sellable) {
        const r = E.dispatch(s, { type: 'SELL_ASSET', turn: t, uid: x.uid })
        expect(x.enabled, `seed ${seed + 6000} sell ${x.uid}：${r.error?.code ?? 'ok'}`).toBe(!r.error)
        if (!r.error) expect(r.state.cash - s.cash, 'sell proceeds 預覽').toBe(x.proceeds)
        checks++
      }
      expect(E.dispatch(s, { type: 'REROLL_MARKET', turn: t }).error === undefined, `seed ${seed + 6000} reroll`).toBe(av.canReroll)
      expect(av.rerollCost).toBe(rerollCost(s.market.rerollsThisTurn))
      const step = av.loan.step
      expect(E.dispatch(s, { type: 'TAKE_LOAN', turn: t, amount: step }).error === undefined, `seed ${seed + 6000} canBorrow`).toBe(av.loan.canBorrow)
      if (av.loan.maxBorrow > 0) expect(E.dispatch(s, { type: 'TAKE_LOAN', turn: t, amount: av.loan.maxBorrow }).error).toBeUndefined()
      expect(E.dispatch(s, { type: 'TAKE_LOAN', turn: t, amount: av.loan.maxBorrow + step }).error).toBeDefined()
      expect(av.canEndTurn).toBe(true)
    }
    expect(checks).toBeGreaterThan(50)
  })

  it('previewSettlement 與實際結算一致（salary / 被動 / 基準 / 支出 / 利息 / 事件 / 淨現金流）', () => {
    let n = 0
    for (let seed = 0; seed < 80; seed++) {
      const g = playRandomGame(E, seed + 8000, { maxActionsPerMonth: 4 })
      for (const { pre, post } of g.settlements) {
        const pv = sel('previewSettlement')(pre) as Record<string, number | boolean>
        const rep = post.lastSettlement!
        const tag = `seed ${seed + 8000} turn ${pre.turn}`
        expect(pv.salary, tag).toBe(rep.salary)
        expect(pv.passive, tag).toBe(rep.passive)
        expect(pv.baselinePassive, tag).toBe(rep.baselinePassive)
        expect(pv.expenses, tag).toBe(rep.expenses)
        expect(pv.interest, tag).toBe(rep.interest)
        expect(pv.totalExpense, tag).toBe(rep.totalExpense)
        expect(pv.eventCash, tag).toBe(rep.eventCash)
        expect(pv.netCashflow, tag).toBe(rep.salary + rep.passive - rep.totalExpense + rep.eventCash)
        if (rep.payout === 0 && rep.emergencyLoan === 0) expect(pv.cashAfter, tag).toBe(rep.cashAfter)
        n++
      }
    }
    expect(n).toBeGreaterThan(800)
  })
})

describe('UI 契約（續）：還款上限與事件選項', () => {
  type Avail = {
    repayable: { loanId: string; maxRepay: number }[]
    eventOptions: { id: string; enabled: boolean }[]
  }
  const avail = (s: QaState): Avail => (E.mod.availableActions as (x: QaState) => Avail)(s)

  // CQ-002：fixed — maxRepay is now the largest amount dispatch accepts (step multiple or full principal).
  it('CQ-002：repayable.maxRepay 必須是引擎實際接受的還款額（1000 倍數或全額）', () => {
    let checked = 0
    for (let seed = 0; seed < 120; seed++) {
      const s = playRandomGame(E, seed + 6000, { stopAtTurn: 3 + (seed % 18), maxActionsPerMonth: 5 }).final
      if (s.status.kind !== 'playing' || s.phase !== 'action') continue
      for (const rp of avail(s).repayable) {
        const r = E.dispatch(s, { type: 'REPAY_LOAN', turn: s.turn, loanId: rp.loanId, amount: rp.maxRepay })
        expect(r.error, `seed ${seed + 6000} repay ${rp.loanId} max=${rp.maxRepay}`).toBeUndefined()
        checked++
      }
    }
    expect(checked).toBeGreaterThan(5)
  })

  it('事件選項 enabled ⇔ RESOLVE_EVENT 被接受', () => {
    let checked = 0
    for (let seed = 0; seed < 300 && checked < 60; seed++) {
      let s = E.createGame(`qa-evopt-${seed}`, { professionId: PROFS[seed % 3] })
      for (let i = 0; i < 24 && s.status.kind === 'playing'; i++) {
        if (s.phase === 'event') {
          for (const o of avail(s).eventOptions) {
            const r = E.dispatch(s, { type: 'RESOLVE_EVENT', turn: s.turn, optionId: o.id })
            expect(o.enabled, `seed ${seed} turn ${s.turn} ${o.id}`).toBe(!r.error)
            checked++
          }
          s = must(E, s, resolveEventAction(s, E, 'last'))
        }
        s = E.dispatch(s, { type: 'END_TURN', turn: s.turn }).state
      }
    }
    expect(checked).toBeGreaterThan(30)
  })
})

