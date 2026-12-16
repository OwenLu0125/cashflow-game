import type { GameView } from '../game/useGame'
import { GameButton } from './GameButton'
import { EconomyPreview } from './Hud'
import { signed } from '../format'

export function EventPanel({ event, turn, pending, choose, economy }: {
  event: GameView['event']
  turn: number
  pending: boolean
  choose: (option: 'A' | 'B') => void
  economy?: GameView['economy']
}) {
  return <section className="event-panel panel" data-testid="event-panel" data-event-id={event?.def.id ?? ''} data-pending={pending}>
    <header className="panel-heading"><h2>本月事件</h2>{pending && <span className="pending-label"><i className="pending-dot"/> 待處理</span>}</header>
    {economy && <EconomyPreview economy={economy}/>}
    <div className="event-slip receipt">
      {event ? <>
        <small className="event-kind">{event.def.kind === 'choice' ? '抉擇' : event.def.kind === 'luck' ? '好運' : '意外'}</small>
        <h3>{event.def.name}</h3>
        <p>{event.def.text}</p>
        {pending && <div className="event-options">{event.def.choices?.map(({ id, label }) =>
          <GameButton key={id} id={`btn-event-${id}`} onClick={() => choose(id)}
            reason={event.canChoose[id] ? undefined : '目前條件不足，無法選擇'}>{id} · {label}</GameButton>)}</div>}
        {event.outcome && <p className="event-outcome">{event.choice && `已選 ${event.choice} · `}{event.outcome}</p>}
        {event.cashAtSettlement !== 0 && !event.outcome.includes('結算時現金') && <small>結算入帳 {signed(event.cashAtSettlement)}</small>}
      </> : <div className="event-quiet"><span aria-hidden="true">✦</span><h3>第 {turn} 月無事件</h3><p>先逛市場，布置你的資產板。</p></div>}
    </div>
  </section>
}
