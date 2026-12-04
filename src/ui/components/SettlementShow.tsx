import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { CardIcon } from '../art/CardIcon'
import { cardView as cardById } from '../game/viewModel'
import type { Settlement } from '../game/engine'
import { money, multiplier, signed } from '../format'
import { GameButton } from './GameButton'

function cardTimes(count: number) {
  let elapsed = 0
  return Array.from({ length: count }, (_, index) => {
    const start = elapsed
    elapsed += Math.max(80, 200 * 0.85 ** index)
    return start
  })
}

export function SettlementShow({ settlement, speed, taps, advance }: {
  settlement: Settlement
  speed: number
  taps: number
  advance: () => void
}) {
  const reduced = useReducedMotion()
  const [elapsed, setElapsed] = useState(0)
  const [done, setDone] = useState(false)
  const starts = cardTimes(settlement.lines.length)
  const expenseAt = (starts.at(-1) ?? 0) + (starts.length ? 300 : 0)
  const resultAt = expenseAt + 370
  const final = !speed || reduced || taps >= 2 || elapsed >= resultAt

  useEffect(() => {
    if (final) {
      const timer = window.setTimeout(() => setDone(true), 1200)
      return () => window.clearTimeout(timer)
    }
    let previous = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const delta = (now - previous) * (taps ? 3 : speed)
      previous = now
      setElapsed((time) => time + delta)
    }, 25)
    return () => window.clearInterval(timer)
  }, [final, speed, taps])

  if (done) return null
  const activeStage = starts.findLastIndex((start) => start <= elapsed)
  const active = settlement.lines[activeStage]
  const multiplierHit = active && active.multBefore !== active.multAfter
  return <motion.aside className="settlement-show" data-testid="settlement" data-net={settlement.net}
    aria-label={`第 ${settlement.turn} 月結算`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
    <header><span>第 {settlement.turn} 月結算</span>
      <GameButton id="btn-settlement-skip" onClick={() => { if (final) setDone(true); else advance() }}>{final ? '關閉' : taps ? '跳過' : '加速 ▶▶'}</GameButton>
    </header>
    {!final && elapsed < expenseAt && <div className="settlement-cards" aria-hidden="true">
      {settlement.lines.map((line, index) => <motion.div key={line.assetId} className={`settlement-card ${index === activeStage && multiplierHit ? 'multiplier-hit' : ''}`}
        animate={index === activeStage ? { y: [0, -7, 0] } : { y: 0 }}
        transition={{ duration: 0.2 / (taps ? 3 : speed) }}>
        <CardIcon id={line.templateId}/><small>{cardById(line.templateId).name}</small>
        {index === activeStage && <motion.b className="flying-income" initial={{ y: 0, opacity: 1 }} animate={{ y: 48, opacity: 0 }}
          transition={{ duration: 0.2 / (taps ? 3 : speed) }}>{signed(line.cardCashflow)}</motion.b>}
      </motion.div>)}
    </div>}
    <motion.div className="settlement-passive" key={multiplierHit && !final && elapsed < expenseAt ? active.assetId : 'passive'}
      animate={multiplierHit && !final && elapsed < expenseAt ? { scale: [1, 1.3, 1] } : undefined}
      transition={{ duration: 0.3, ease: 'backOut' }}>
      {final || elapsed >= expenseAt ? <>實際被動收入 <b>{signed(settlement.passive)}</b></>
        : multiplierHit ? <b className="gold">{multiplier(active.multBefore)} → {multiplier(active.multAfter)}</b>
          : active ? <b className="good">{signed(active.cardCashflow)}</b> : <span>資產入帳</span>}
    </motion.div>
    {(final || elapsed >= expenseAt) && <div className="settlement-deductions">
      <span>薪資 {signed(settlement.salary)}</span>
      <span className={`bad ${final ? '' : 'expense-bite'}`}>總支出 {signed(-settlement.totalExpense)}</span>
      {settlement.eventCash !== 0 && <span>事件 {signed(settlement.eventCash)}</span>}
      {settlement.emergencyLoan > 0 && <strong className="bad">⚠ 緊急信貸 {signed(settlement.emergencyLoan)}</strong>}
    </div>}
    {final && <div className="settlement-final"><strong className="stamp">本月淨 {signed(settlement.net)}</strong><small>結算現金 {money(settlement.cashAfter)}</small></div>}
  </motion.aside>
}
