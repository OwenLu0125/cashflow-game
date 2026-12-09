import type { BuyPreview } from '../game/engine'
import { CardIcon } from '../art/CardIcon'
import { directionArrow, money, multiplier, multiplierAdd, percent, signed } from '../format'
import { GameButton } from './GameButton'

const tags = { property: '房產', market: '市場', physical: '實體', digital: '數位', frugal: '節流' }

export function MarketCard({ offer }: { offer: BuyPreview }) {
  const { card, downPayment } = offer
  const effect = card.expenseChange ? `支出 ${signed(card.expenseChange)}` : card.multMul ? multiplier(card.multMul)
    : card.multAdd ? multiplierAdd(card.multAdd) : `${signed(card.cashflow)}/月`
  const effectColor = card.expenseChange ? (card.expenseChange < 0 ? 'ink-teal' : 'ink-red')
    : card.multAdd || card.multMul ? 'ink-gold' : card.cashflow < 0 ? 'ink-red' : 'ink-teal'
  return <div className={`receipt market-card tag-${card.tag}${offer.unaffordable ? ' unaffordable' : ''}`}>
    <div className="tag-band"><span>{tags[card.tag]}</span><span aria-label={`階級 ${card.tier}`}>{'◆'.repeat(card.tier)}</span></div>
    <strong className="card-name">{card.name}</strong>
    <CardIcon id={card.id}/>
    <b className={`card-flow ${effectColor}`}>{effect}</b>
    <div className="card-price">{money(card.price)} <span>／ 頭期 {money(downPayment)}</span></div>
    {card.effectText && <p className="card-effect" title={card.effectText}>{card.effectText}</p>}
  </div>
}

export function OfferActions({ offer, act, id, className }: {
  offer: BuyPreview; act: () => void; id?: string; className: string
}) {
  return <div className={`offer-actions ${className}`}>
    <GameButton id={id} showReason={false} reason={offer.canBuy ? undefined : offer.reason ?? '無法買入'}
      onClick={act}>{offer.buyLabel}</GameButton>
    {offer.needsReplace && <GameButton onClick={act}>替換…</GameButton>}
  </div>
}

function PreviewChange({ label, before, after, change, expense = false }: {
  label: string; before: number; after: number; change: number; expense?: boolean
}) {
  const tone = change === 0 ? undefined : (expense ? change < 0 : change > 0) ? 'good' : 'bad'
  return <div><dt>{label}</dt><dd className={tone}>
    {money(before)} → {money(after)} {directionArrow(change)}
  </dd></div>
}

export function OfferPreview({ offer, replaceNet }: { offer: BuyPreview; replaceNet?: number }) {
  return <div className="offer-preview">
    <strong>買入預覽</strong>
    <dl>
      <PreviewChange label="實際被動收入" before={offer.passiveBefore} after={offer.passiveAfter} change={offer.effectiveCashflow}/>
      {(offer.baselinePassiveBefore !== offer.passiveBefore || offer.baselinePassiveAfter !== offer.passiveAfter) &&
        <PreviewChange label="基準被動" before={offer.baselinePassiveBefore} after={offer.baselinePassiveAfter} change={offer.baselinePassiveChange}/>}
      <PreviewChange label="總支出" before={offer.totalExpenseBefore} after={offer.totalExpenseAfter} change={offer.expenseChange} expense/>
      <div><dt>破圈進度</dt><dd>{percent(offer.progressBefore)} → {percent(offer.progressAfter)}</dd></div>
      <div><dt>頭期</dt><dd>{money(offer.downPayment)}</dd></div>
      <div><dt>新增貸款</dt><dd>{money(offer.newLoan)}</dd></div>
      <div><dt>新增利息／月</dt><dd className={offer.newInterest > 0 ? 'bad' : undefined}>{signed(offer.newInterest)}</dd></div>
      {replaceNet !== undefined && <div><dt>賣出入帳</dt><dd>{signed(replaceNet)}</dd></div>}
    </dl>
    <small className={offer.effectiveCashflow > 0 ? 'good' : offer.effectiveCashflow < 0 ? 'bad' : undefined}>
      買入後被動收入變化 {signed(offer.effectiveCashflow)}／月
    </small>
  </div>
}
