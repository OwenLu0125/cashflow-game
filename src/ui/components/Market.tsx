import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { GameView } from '../game/useGame'
import { GameButton } from './GameButton'
import { MarketCard, OfferPreview } from './MarketCard'
import { money } from '../format'

export function Market({ view, mobile, selected, onSelect, onBuy, reroll, instant, hint }: {
  view: GameView
  mobile: boolean
  selected: number | null
  onSelect: (index: number) => void
  onBuy: (index: number) => void
  reroll: () => void
  instant: boolean
  hint?: ReactNode
}) {
  const reduced = useReducedMotion()
  const rail = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(0)
  return <section className="market panel" aria-label="機會市場">
    <header className="panel-heading">
      <h2>機會市場 <small>本月</small></h2>
      {hint}
      <GameButton id="btn-reroll" onClick={reroll}
        reason={view.canReroll ? undefined : view.settleBlockedReason ?? '現金不足'}>重抽 {money(view.rerollCost)}</GameButton>
    </header>
    <div className="market-rail" ref={rail} onScroll={mobile ? () => {
      const element = rail.current
      const first = element?.firstElementChild
      if (element && first) setPage(Math.round(element.scrollLeft / (first.clientWidth + 12)))
    } : undefined}>
      {view.offers.map((offer, index) => offer ? <motion.article key={`${view.turn}-${index}-${offer.card.id}`}
        className={`offer-slot ${selected === index ? 'selected' : ''}`}
        tabIndex={-1}
        data-testid={`offer-${index}`} data-card-id={offer.card.id} data-can-buy={offer.canBuy}
        initial={instant ? false : { opacity: 0, y: reduced ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0.15 : 0.22, delay: reduced ? 0 : index * 0.055 }}>
        <motion.button className="card-control" type="button" aria-label={`查看${offer.card.name}的買入預覽`}
          aria-pressed={selected === index} onClick={() => {
            if (!mobile && selected === index && (offer.canBuy || offer.needsReplace)) onBuy(index)
            else onSelect(index)
          }} whileTap={reduced ? undefined : { scale: 0.97 }}>
          <MarketCard offer={offer}/>
        </motion.button>
        {mobile && <GameButton className="buy-button" onClick={() => onSelect(index)}>
          {offer.needsReplace ? '替換…' : offer.canBuy ? '買入' : '查看預覽'}
        </GameButton>}
        {!mobile && <>
          <GameButton id={`btn-buy-${index}`} className="buy-button" showReason={offer.canBuy || offer.needsReplace} onClick={() => onBuy(index)}
            reason={offer.canBuy || (offer.needsReplace && !view.settleBlockedReason) ? undefined : offer.reason ?? '無法買入'}>{offer.needsReplace ? '替換…' : '買入'}</GameButton>
          <OfferPreview offer={offer}/>
        </>}
      </motion.article> : <div className="offer-empty" key={index} data-testid={`offer-empty-${index}`}>已售出／空</div>)}
    </div>
    {mobile && <div className="carousel-dots" aria-label="市場卡片位置">
      {view.offers.map((_, index) => <GameButton key={index} pressed={page === index} label={`前往第 ${index + 1} 張卡`}
        onClick={() => rail.current?.children[index]?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'nearest', inline: 'center' })}>●</GameButton>)}
    </div>}
  </section>
}
