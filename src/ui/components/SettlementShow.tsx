import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { CardIcon } from '../art/CardIcon'
import { cardView as cardById } from '../game/viewModel'
import type { Settlement } from '../game/engine'
import { money, multiplier, signed } from '../format'
import { GameButton } from './GameButton'

function cardStages(lines: Settlement['lines']) {
  let total = 0
  let start = 0
  return lines.map((line, index) => {
    const duration = Math.max(80, 200 * 0.85 ** index)
    // Accumulate the supplied display amounts for the running tally only.
    total += line.cardCashflow
    const stage = { line, start, duration, total }
    start += duration
    return stage
  })
}

function FlyingIncome({ cashflow, target, duration }: {
  cashflow: number
  target: RefObject<HTMLElement | null>
  duration: number
}) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!ref.current || !target.current) return
    const from = ref.current.getBoundingClientRect()
    const to = target.current.getBoundingClientRect()
    const flight = ref.current.animate([
      { transform: 'translate(0, 0)', opacity: 1 },
      { opacity: 1, offset: 0.65 },
      {
        transform: `translate(${to.x - from.x + (to.width - from.width) / 2}px, ${to.y - from.y + (to.height - from.height) / 2}px)`,
        opacity: 0,
      },
    ], { duration, easing: 'ease-out', fill: 'both' })
    return () => flight.cancel()
  }, [duration, target])
  return <b ref={ref} className="flying-income">{signed(cashflow)}</b>
}

export function SettlementShow({ settlement, speed, taps, advance, onActiveAsset }: {
  settlement: Settlement
  speed: number
  taps: number
  advance: () => void
  onActiveAsset: (id: string | null) => void
}) {
  const reduced = useReducedMotion()
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState(false)
  const tally = useRef<HTMLElement>(null)
  const stages = cardStages(settlement.lines)
  const last = stages.at(-1)
  const passiveAt = last ? last.start + Math.max(last.duration, 300) : 0
  const expenseAt = passiveAt + 170
  const eventAt = settlement.eventCash !== 0 ? expenseAt + 100 : expenseAt
  const loanAt = settlement.emergencyLoan > 0 ? eventAt + 100 : eventAt
  const resultAt = loanAt + 250
  const rate = taps ? 3 : speed
  const final = !speed || !!reduced || taps >= 2 || elapsed >= resultAt
  const summary = final || elapsed >= passiveAt
  const activeIndex = summary ? -1 : stages.findLastIndex(({ start }) => start <= elapsed)
  const active = stages[activeIndex]
  const activeId = active?.line.assetId ?? null
  const multiplierStage = stages.findLast(({ line, start }) =>
    start <= elapsed && elapsed < start + 300 && line.multBefore !== line.multAfter)
  const tallyBeforeArrival = active && elapsed < active.start + active.duration * 0.75
  const runningTotal = tallyBeforeArrival ? stages[activeIndex - 1]?.total ?? 0 : active?.total ?? 0

  useEffect(() => {
    onActiveAsset(activeId)
    return () => onActiveAsset(null)
  }, [activeId, onActiveAsset])

  useEffect(() => {
    if (done) return
    if (final) {
      const timer = window.setTimeout(() => setDone(true), 1700)
      return () => window.clearTimeout(timer)
    }
    let previous = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = (now - previous) * rate
      previous = now
      setElapsed((time) => time + delta)
    }, 16)
    return () => window.clearInterval(timer)
  }, [done, final, rate])

  return <AnimatePresence>
    {!done && <motion.aside className={`receipt settlement-show${speed ? '' : ' settlement-instant'}`} data-testid="settlement" data-net={settlement.net}
      aria-label={`第 ${settlement.turn} 月結算`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: !speed && !reduced ? 0 : 0.15 }}>
      <header><span>第 {settlement.turn} 月結算</span>
        <GameButton id="btn-settlement-skip" onClick={() => { if (final) setDone(true); else advance() }}>
          {final ? '關閉' : taps ? '跳過' : '加速 ▶▶'}
        </GameButton>
      </header>
      {stages.length > 0 && !reduced && !!speed && <div className="settlement-cards" aria-hidden="true">
        {stages.map(({ line, duration }, index) => {
          const visible = summary || index <= activeIndex
          const current = index === activeIndex
          return <div key={line.assetId} className="settlement-chip">
            {visible && <motion.div className={`settlement-card${current && multiplierStage === stages[index] ? ' multiplier-hit' : ''}`}
              initial={current ? { opacity: 0, y: 6, scale: .88 } : false}
              animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: duration / rate / 1000 }}>
              <CardIcon id={line.templateId}/><small>{cardById(line.templateId).name}</small>
            </motion.div>}
            {current && line.cardCashflow !== 0 && <FlyingIncome cashflow={line.cardCashflow} target={tally} duration={duration / rate}/>}
          </div>
        })}
      </div>}
      <div className="settlement-passive">
        {summary ? <>實際被動收入 <b>{signed(settlement.base)} {multiplier(settlement.mult)} = {signed(settlement.passive)}</b></>
          : active && <>
            <span>累計基礎收入 <b ref={tally}>{signed(runningTotal)}</b></span>
            {multiplierStage && <motion.b key={multiplierStage.line.assetId} className="settlement-mult"
              animate={{ scale: [1, 1.3, 1] }} transition={{ duration: .3 / rate, ease: 'backOut' }}>
              {multiplier(multiplierStage.line.multBefore)} → {multiplier(multiplierStage.line.multAfter)}
            </motion.b>}
          </>}
      </div>
      <div className={`settlement-deductions${final || elapsed >= expenseAt ? '' : ' settlement-pending'}`}>
        <span>薪資 {signed(settlement.salary)}</span>
        <span className="settlement-expense">總支出 {signed(-settlement.totalExpense)}</span>
        {settlement.eventCash !== 0 && <span className={final || elapsed >= eventAt ? undefined : 'settlement-pending'}>事件 {signed(settlement.eventCash)}</span>}
        {settlement.emergencyLoan > 0 && <strong className={`settlement-expense${final || elapsed >= loanAt ? '' : ' settlement-pending'}`}>⚠ 緊急信貸 {signed(settlement.emergencyLoan)}</strong>}
      </div>
      <div className={`settlement-final${final ? '' : ' settlement-pending'}`}>
        <strong className="stamp">本月淨 {signed(settlement.net)}</strong><small>結算現金 {money(settlement.cashAfter)}</small>
      </div>
    </motion.aside>}
  </AnimatePresence>
}
