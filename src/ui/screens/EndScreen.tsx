import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { GameView } from '../game/useGame'
import { money, signed } from '../format'
import { GameButton } from '../components/GameButton'
import { ProfessionArt } from '../art/ProfessionArt'

export function EndScreen({ view, again, title, instant }: { view: GameView; again: () => void; title: () => void; instant: boolean }) {
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(true)
  useEffect(() => {
    const timer = window.setTimeout(() => setPlaying(false), 1800)
    return () => window.clearTimeout(timer)
  }, [])
  const { status, lastSettlement } = view
  if (status.kind === 'playing') return null
  const won = status.kind === 'won'
  const result = won ? 'won' : status.reason
  const heading = won ? '你已脫離老鼠賽跑' : result === 'bankrupt' ? '破產' : '時間到'
  const numbers = lastSettlement ?? view.settlement
  const animated = won && playing && !reduced && !instant
  return <main className={`end-screen outcome-${result}`} data-testid="end-screen" data-status={result}
    onClick={() => setPlaying(false)}>
    {won && animated && <div className="confetti" aria-hidden="true">{Array.from({ length: 20 }, (_, index) => <i key={index}
      style={{ left: `${index * 5}%`, animationDelay: `${(index % 5) * .09}s` }}/>)}</div>}
    <div className={animated ? 'end-print printing' : 'end-print'}>
      <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} className="receipt end-receipt">
        <ProfessionArt id="receipt"/>
        <p>第 {status.turn} 月 · 最終結算</p>
        <h1 className="stamp">{heading}</h1>
        <p>{won ? '基準被動收入已連續達到總支出。' : result === 'bankrupt' ? '結算後現金不足，信用額度無法補足缺口。' : '最後一個月已結算，尚未達到連續破圈條件。'}</p>
        <dl>
          <div><dt>現金</dt><dd>{money(view.cash)}</dd></div>
          <div><dt>實際被動收入</dt><dd>{signed(numbers.passive)}</dd></div>
          <div><dt>基準被動收入</dt><dd>{signed(numbers.baselinePassive)}</dd></div>
          <div><dt>總支出</dt><dd>{signed(-numbers.totalExpense)}</dd></div>
          <div><dt>未還本金</dt><dd>{money(view.debt)}</dd></div>
        </dl>
        <div className="end-actions">
          <GameButton id="btn-play-again" className="primary" onClick={again} autoFocus>再玩一局</GameButton>
          <GameButton id="btn-title" onClick={title}>回標題</GameButton>
        </div>
      </motion.section>
    </div>
  </main>
}
