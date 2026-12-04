import type { BuyPreview } from '../game/engine'
import { CardIcon } from '../art/CardIcon'
import { amount, money, multiplier, multiplierAdd, percent, signed } from '../format'

const tags = { property: '房產', market: '市場', physical: '實體', digital: '數位', frugal: '節流' }

export function MarketCard({ offer }: { offer: BuyPreview }) {
  const { card, downPayment } = offer
  const effect = card.expenseCut ? `支出 ${signed(-card.expenseCut)}` : card.multMul ? multiplier(card.multMul)
    : card.multAdd ? multiplierAdd(card.multAdd) : `${signed(card.cashflow)}/月`
  const blocked = !offer.canBuy && !offer.needsReplace
  return <div className={`receipt market-card tag-${card.tag} ${blocked ? 'unaffordable' : ''}`}>
    <div className="tag-band"><span>{tags[card.tag]}</span><span aria-label={`階級 ${card.tier}`}>{'◆'.repeat(card.tier)}</span></div>
    <strong className="card-name">{card.name}</strong>
    <CardIcon id={card.id}/>
    <b className={`card-flow ${card.multAdd || card.multMul ? 'ink-gold' : 'ink-teal'}`}>{effect}</b>
    <div className="card-price">{money(card.price)} <span>／ 頭期 {money(downPayment)}</span></div>
    {card.effectText && <p className="card-effect" title={card.effectText}>{card.effectText}</p>}
    {blocked && <span className="stamp unavailable-stamp">{offer.reason ?? '無法買入'}</span>}
  </div>
}

export function OfferPreview({ offer, replaceNet }: { offer: BuyPreview; replaceNet?: number }) {
  return <div className="offer-preview">
    <strong>買入預覽</strong>
    <dl>
      <div><dt>實際被動收入</dt><dd>{signed(offer.passiveBefore)} → {signed(offer.passiveAfter)}</dd></div>
      {(offer.baselinePassiveBefore !== offer.passiveBefore || offer.baselinePassiveAfter !== offer.passiveAfter) &&
        <div><dt>基準被動</dt><dd>{signed(offer.baselinePassiveBefore)} → {signed(offer.baselinePassiveAfter)}</dd></div>}
      <div className={offer.card.tag === 'frugal' && offer.totalExpenseAfter < offer.totalExpenseBefore ? 'preview-saving' : undefined}>
        <dt>總支出</dt><dd>{amount(offer.totalExpenseBefore)} → {amount(offer.totalExpenseAfter)}</dd>
      </div>
      <div><dt>破圈進度</dt><dd>{percent(offer.progressBefore)} → {percent(offer.progressAfter)}</dd></div>
      <div><dt>頭期</dt><dd>{money(offer.downPayment)}</dd></div>
      <div><dt>新增貸款</dt><dd>{money(offer.newLoan)}</dd></div>
      <div><dt>新增利息／月</dt><dd>{signed(offer.newInterest)}</dd></div>
      {replaceNet !== undefined && <div><dt>賣出入帳</dt><dd>{signed(replaceNet)}</dd></div>}
    </dl>
    <small>買入後被動收入變化 {signed(offer.effectiveCashflow)}／月</small>
  </div>
}
