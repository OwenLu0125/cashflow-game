import { motion, useReducedMotion } from 'motion/react'
import type { BuyPreview } from '../game/engine'
import type { BoardCardView, GameView } from '../game/useGame'
import { CardIcon } from '../art/CardIcon'
import { multiplier, percent, signed } from '../format'
import { GameButton } from './GameButton'

function BoardSlot({ asset, replacement, replace, sell, move, purchased, instant, activeAsset }: {
  asset: BoardCardView
  replacement: BuyPreview | null | undefined
  replace: () => void
  sell: () => void
  move: (direction: number) => void
  purchased: boolean
  instant: boolean
  activeAsset: string | null
}) {
  const { id, index, card, effectiveCashflow, multBefore, multAfter, isNew, canMoveLeft, canMoveRight } = asset
  const active = activeAsset === id
  const reduced = useReducedMotion()
  return <motion.article layout={!instant && !reduced && replacement === undefined} className={`receipt board-slot tag-${card.tag}${active ? ' settling-asset' : ''}`}
    tabIndex={0} data-testid={`asset-${index}`} data-card-id={card.id} data-asset-id={id}>
    <div className="asset-info">
      <div className="asset-heading">
        <CardIcon id={card.id}/><strong>{card.name}</strong>{isNew && <small className="new-sticker">新</small>}
      </div>
      <div className="asset-stats">
        <b data-testid={`asset-cf-${index}`} data-value={effectiveCashflow} className={card.expenseCut ? 'frugal-cashflow' : undefined}>
          {signed(effectiveCashflow)}／月
        </b>
        {(card.multAdd || card.multMul) && <small>{multiplier(multBefore)} → {multiplier(multAfter)}</small>}
        {!!card.expenseCut && <small className="asset-saving">支出 {signed(-card.expenseCut)}</small>}
      </div>
    </div>
    {replacement !== undefined ? <div className="replacement-controls">
      <small>賣出入帳 {signed(asset.sell.net)} · 進度 {replacement ? percent(replacement.progressAfter) : '—'}</small>
      <GameButton id={`btn-replace-${index}`} onClick={replace}
        reason={replacement?.canBuy ? undefined : replacement?.reason ?? '無法替換'}>換掉這張</GameButton>
    </div> : <div className="asset-controls">
      {canMoveLeft && <GameButton id={`btn-move-left-${index}`} label="向左移動" onClick={() => move(-1)}>◀</GameButton>}
      {canMoveRight && <GameButton id={`btn-move-right-${index}`} label="向右移動" onClick={() => move(1)}>▶</GameButton>}
      <GameButton id={`btn-sell-${index}`} onClick={sell}
        reason={asset.sell.canSell ? undefined : asset.sell.reason ?? '無法賣出'}>賣出 {signed(asset.sell.net)}</GameButton>
    </div>}
    {purchased && <span className="stamp purchased-stamp" aria-hidden="true">已購</span>}
  </motion.article>
}

export function AssetBoard({ view, replacing, cancel, preview, buy, sell, move, purchased, instant, activeAsset }: {
  view: GameView
  replacing: number | null
  cancel: () => void
  preview: (index: number, id: string) => BuyPreview | null
  buy: (index: number, id: string) => void
  sell: (id: string) => void
  move: (id: string, to: number) => void
  purchased: string | null
  instant: boolean
  activeAsset: string | null
}) {
  return <section className={`asset-board panel ${replacing === null ? '' : 'replacing'}`}>
    <header className="panel-heading">
      <h2>我的資產板 <small>左 → 右結算</small></h2>
      {replacing === null ? <span className="board-count">{view.board.length} / {view.boardSlots}</span>
        : <GameButton id="btn-cancel-replace" onClick={cancel}>取消替換</GameButton>}
    </header>
    <div className="board-grid">{Array.from({ length: view.boardSlots }, (_, index) => {
      const asset = view.board[index]
      if (!asset) return <div className="slot-empty" key={`empty-${index}`} data-testid={`slot-empty-${index}`}><span>＋</span><small>空資產格</small></div>
      return <BoardSlot key={asset.id} asset={asset} instant={instant} activeAsset={activeAsset} purchased={purchased === asset.id}
        replacement={replacing === null ? undefined : preview(replacing, asset.id)}
        replace={() => { if (replacing !== null) buy(replacing, asset.id) }}
        move={(direction) => move(asset.id, index + direction)} sell={() => sell(asset.id)}/>
    })}</div>
  </section>
}
