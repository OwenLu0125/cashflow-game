import { useEffect, useRef, useState } from 'react'
import type { GameView } from '../game/useGame'
import { money, signed } from '../format'
import { GameButton } from './GameButton'
import { RollingNumber } from './RollingNumber'

const economyNames = { stable: '平穩', boom: '繁榮', recession: '衰退' }
const economyGlyphs = { stable: '', boom: ' ✦', recession: ' ⚠' }

function MoneyPopups({ cash }: { cash: number }) {
  const previous = useRef(cash)
  const [popups, setPopups] = useState<{ id: number; change: number }[]>([])
  const nextId = useRef(0)
  useEffect(() => {
    const change = cash - previous.current
    previous.current = cash
    if (!change) return
    const id = nextId.current++
    const spawn = requestAnimationFrame(() => setPopups((items) => [...items, { id, change }]))
    return () => cancelAnimationFrame(spawn)
  }, [cash])
  return <span className="money-popups" aria-hidden="true">{popups.map(({ id, change }) =>
    <span key={id} className={change > 0 ? 'good' : 'bad'}
      onAnimationEnd={() => setPopups((items) => items.filter((item) => item.id !== id))}>{signed(change)}</span>)}</span>
}

export function EconomyCard({ economy }: { economy: GameView['economy'] }) {
  return <section className="economy-card panel">
    <h2>景氣</h2>
    <div className="economy">
      <div><small>本月</small><strong className={economy.current}>{economyNames[economy.current]}</strong></div>
      <span aria-hidden="true">→</span>
      <div><small>下月</small><strong className={economy.next}>{economyNames[economy.next]}</strong></div>
    </div>
  </section>
}

export function Hud({ view, speed, cycleSpeed, settlementVisible }: {
  view: GameView
  speed: number
  cycleSpeed: () => void
  settlementVisible: boolean
}) {
  const { turn, maxTurns, economy, profession, cash } = view
  return <header className="hud">
    <div className="hud-turn"><span>第 </span><b data-testid="hud-turn" data-value={turn}>{turn}</b><span> / {maxTurns} 月</span></div>
    <div className="economy" data-testid="hud-economy" data-economy={economy.current} data-next={economy.next}>
      <span className={economy.current}>{economyNames[economy.current]}</span>
      <span>→ <span className="next-label">下月 </span></span><span className={economy.next}>{economyNames[economy.next]}{economyGlyphs[economy.next]}</span>
    </div>
    <div className="cash" title="目前可用現金"><span className="cash-label">現金</span>
      <RollingNumber id="hud-cash" value={cash} format={money} instant={!speed || settlementVisible}/>
      {!!speed && !settlementVisible && <MoneyPopups cash={cash}/>}
    </div>
    <span className="profession-chip">{profession.name}</span>
    <GameButton id="btn-anim-speed" className="speed-chip" onClick={cycleSpeed} label={`演出速度 ${speed ? `${speed}×` : '即時'}`}><span>演出速度 </span>{speed ? `${speed}×` : '即時'}</GameButton>
  </header>
}
