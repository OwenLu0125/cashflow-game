import { Tutorial } from '../tutorial/Tutorial'
import { classic } from '../tutorial/classic'
import { useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { ARCHETYPES } from '../game/archetypes'
import type { GameView } from '../game/useGame'
import { money, signed } from '../format'
import { GameButton } from '../components/GameButton'
import { CardIcon } from '../art/CardIcon'
import { ProfessionArt } from '../art/ProfessionArt'

const PRINT_MS = 1350
const FADE_MS = 150
const SLOT_MS = 80

export function EndScreen({ view, again, title, instant }: { view: GameView; again: () => void; title: () => void; instant: boolean }) {
  const reduced = useReducedMotion()
  const [playing, setPlaying] = useState(true)
  const { status, lastSettlement, archetype, board, boardSlots } = view
  if (status.kind === 'playing' || !archetype) return null
  const won = status.kind === 'won'
  const result = won ? 'won' : status.reason
  const heading = won ? '你已脫離老鼠賽跑' : result === 'bankrupt' ? '破產' : '時間到'
  const numbers = lastSettlement ?? view.settlement
  const copy = ARCHETYPES[archetype]
  const tagline = copy.tagline[result]
  const slots = Math.max(boardSlots, board.length)
  const animated = playing && !reduced && !instant
  const slotStart = won ? PRINT_MS : FADE_MS
  return <main className={`end-screen outcome-${result}${animated ? ' end-animating' : ''}`} data-testid="end-screen" data-status={result}
    onClick={() => setPlaying(false)}>
    <Tutorial course={classic}/>
    {won && animated && <div className="confetti" aria-hidden="true">{Array.from({ length: 20 }, (_, index) => <i key={index}
      style={{ left: `${index * 5}%`, animationDelay: `${(index % 5) * .09}s` }}/>)}</div>}
    <div className={won && animated ? 'end-print printing' : 'end-print'} style={{ animationDuration: `${PRINT_MS}ms` }}>
      <section className="receipt end-receipt" style={{ animation: animated ? `fade-in ${FADE_MS}ms ease-out both` : undefined }}>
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
        <section className="ending-summary" aria-label="這局的收據">
          <h2>這局的資產板</h2>
          <div className="ending-board-thumb" data-testid="ending-board-thumb">
            {Array.from({ length: slots }, (_, index) => {
              const card = board[index]?.card
              return <div key={index} className={`ending-thumb-slot ${card ? `receipt tag-${card.tag}` : 'ending-thumb-empty'}`}
                data-testid={`ending-thumb-${card ? 'slot' : 'empty'}-${index}`} data-card-id={card?.id}
                role={card ? 'img' : undefined} aria-label={card?.name} title={card?.name}
                style={{ animationDelay: `${slotStart + index * SLOT_MS}ms` }}>
                {card && <CardIcon id={card.id}/>}
              </div>
            })}
          </div>
          <div className="ending-stamp-row">
            {won && <p data-testid="ending-freedom-month" data-value={status.turn}>破圈月份：<b>第 {status.turn} 月</b></p>}
            <strong className="stamp ending-archetype" data-testid="ending-archetype" data-archetype={archetype} data-outcome={result}
              style={{ backgroundColor: copy.color, animationDelay: `${slotStart + slots * SLOT_MS}ms` }}
              onAnimationEnd={() => setPlaying(false)}>{copy.name}</strong>
          </div>
          {tagline && <p className="ending-tagline" data-testid="ending-tagline">{tagline}</p>}
          <p className="ending-hint" data-testid="ending-hint">▸ {copy.hint}</p>
        </section>
        <div className="end-actions">
          <GameButton id="btn-play-again" className="primary" onClick={again} autoFocus>再玩一局</GameButton>
          <GameButton id="btn-title" onClick={title}>回標題</GameButton>
        </div>
      </section>
    </div>
  </main>
}
