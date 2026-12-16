import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import type { BuyPreview } from '../game/engine'
import type { BoardCardView, GameView } from '../game/useGame'
import { CardIcon } from '../art/CardIcon'
import { multiplier, percent, signed } from '../format'
import { GameButton } from './GameButton'
import { RollingNumber } from './RollingNumber'
import type { SettlementPlayback } from '../hooks/useSettlementPlayback'

function BoardSlot({ asset, replacement, replace, sell, move, purchased, instant, playback }: {
  asset: BoardCardView
  replacement: BuyPreview | null | undefined
  replace: () => void
  sell: () => void
  move: (direction: number) => void
  purchased: boolean
  instant: boolean
  playback: SettlementPlayback
}) {
  const { id, index, card, effectiveCashflow, multBefore, multAfter, isNew } = asset
  const cardPlayback = playback.cardAt(index)
  const line = cardPlayback?.line
  const active = playback.activeSlot === index
  const hit = playback.step?.sourceUid === id ? playback.step : undefined
  const locked = playback.visible && !playback.final ? '結算中…' : undefined
  const reduced = useReducedMotion()
  return <motion.article layout={!instant && !reduced && replacement === undefined && !playback.showingBoard}
    className={`receipt board-slot tag-${card.tag}${cardPlayback?.popping ? ' settling-asset' : ''}${hit ? ' multiplier-hit' : ''}`}
    style={hit || cardPlayback?.popping ? { animationDelay: `${hit ? playback.smashDelay : cardPlayback?.popDelay}ms` } : undefined}
    tabIndex={0} data-testid={`asset-${index}`} data-card-id={card.id} data-asset-id={id} data-settling={active}>
    <div className="asset-info">
      <div className="asset-heading">
        <CardIcon id={card.id}/><strong>{card.name}</strong>{isNew && <small className="new-sticker">新</small>}
      </div>
      <div className={`asset-stats-row${isNew && !locked ? ' new-asset-stats' : ''}`}>
        <div className="asset-stats">
          <b data-testid={`asset-cf-${index}`} data-value={effectiveCashflow}
            className={!line && card.expenseChange ? 'frugal-cashflow' : effectiveCashflow < 0 ? 'ink-red' : undefined}>
            {cardPlayback?.showSubtotal && line ? <span className="settled-cashflow">小計{' '}
              <RollingNumber id="settlement-card-subtotal" value={line.subtotal} format={signed}
                initialValue={cardPlayback.previousSubtotal} instant={!cardPlayback.rolling} duration={playback.rollDuration / 1000}/>
            </span> : line ? <span className="settled-cashflow" data-testid="settlement-card-cashflow"
              data-value={line.baseCashflow}>{signed(line.baseCashflow)}</span> : <>{signed(effectiveCashflow)}／月</>}
          </b>
          {(card.multAdd || card.multMul) && <small>{multiplier(multBefore)} → {multiplier(multAfter)}</small>}
          {!!card.expenseChange && <small className={`asset-saving ${card.expenseChange < 0 ? 'ink-teal' : 'ink-red'}`}>
            支出 {signed(card.expenseChange)}
          </small>}
        </div>
        {hit && <strong key={hit.start} className="stamp multiplier-stamp" style={{ animationDelay: `${playback.smashDelay}ms` }}
          data-testid="settlement-multiplier-stamp" data-value={hit.multAfter} aria-hidden="true">{hit.stamp}</strong>}
        {purchased && <small className="stamp purchased-stamp" aria-hidden="true">已購</small>}
      </div>
    </div>
    {replacement !== undefined ? <div className="replacement-controls">
      <small>賣出入帳 {signed(asset.sell.net)} · 進度 {replacement ? percent(replacement.progressAfter) : '—'}</small>
      <GameButton id={`btn-replace-${index}`} onClick={replace}
        reason={replacement?.canBuy ? undefined : replacement?.reason ?? '無法替換'}>換掉這張</GameButton>
    </div> : <div className="asset-controls">
      {asset.canMoveLeft && <GameButton id={`btn-move-left-${index}`} label="向左移動" onClick={() => move(-1)} reason={locked} showReason={false}>◀</GameButton>}
      {asset.canMoveRight && <GameButton id={`btn-move-right-${index}`} label="向右移動" onClick={() => move(1)} reason={locked} showReason={false}>▶</GameButton>}
      <GameButton id={`btn-sell-${index}`} onClick={sell}
        reason={locked ?? (asset.sell.canSell ? undefined : asset.sell.reason ?? '無法賣出')}
        showReason={!locked}>賣出 {signed(asset.sell.net)}</GameButton>
    </div>}
    {cardPlayback?.showNumber && <b className={`settlement-card-pop ${cardPlayback.line.baseCashflow < 0 ? 'ink-red' : 'ink-teal'}`}
      style={{ animationDelay: `${cardPlayback.popDelay}ms` }} data-testid="settlement-card-pop"
      data-value={cardPlayback.line.baseCashflow} aria-hidden="true">{cardPlayback.cashflowPop}</b>}
  </motion.article>
}

export function AssetBoard({ view, replacing, cancel, preview, buy, sell, move, purchased, instant, playback, settlement }: {
  view: GameView
  replacing: number | null
  cancel: () => void
  preview: (index: number, id: string) => BuyPreview | null
  buy: (index: number, id: string) => void
  sell: (id: string) => void
  move: (id: string, to: number) => void
  purchased: string | null
  instant: boolean
  playback: SettlementPlayback
  settlement: ReactNode
}) {
  const { board } = view
  return <section className={`asset-board panel ${replacing === null ? '' : 'replacing'}`} aria-label="我的資產板" data-testid="asset-board">
    <div className="board-heading-row">
      <header className="panel-heading">
        <h2>我的資產板 <small>左 → 右結算</small></h2>
        {replacing === null ? <span className="board-count">{board.length} / {view.boardSlots}</span>
          : <GameButton id="btn-cancel-replace" onClick={cancel}>取消替換</GameButton>}
      </header>
      {settlement}
    </div>
    <div className="board-grid">{Array.from({ length: Math.max(view.boardSlots, board.length) }, (_, index) => {
      const asset = board[index]
      if (!asset) return <div className="slot-empty" key={`empty-${index}`}
        data-testid={`slot-empty-${index}`} data-settling={false}><span>＋</span><small>空資產格</small></div>
      return <BoardSlot key={asset.id} asset={asset} instant={instant} playback={playback}
        purchased={purchased === asset.id}
        replacement={replacing === null ? undefined : preview(replacing, asset.id)}
        replace={() => { if (replacing !== null) buy(replacing, asset.id) }}
        move={(direction) => move(asset.id, asset.index + direction)} sell={() => sell(asset.id)}/>
    })}</div>
  </section>
}
