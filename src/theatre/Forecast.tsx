import { useState } from 'react'
import { games, shows, money, settle, type Id, type Scene, type State } from './engine'

export function Forecast({ id, s, scene }: { id: Id; s: State; scene: Scene }) {
  const [time, setTime] = useState(0)
  const unit = shows[id].unit
  const max = id === 'echo' ? 60 : 90
  const rows = scene.choices.map((c) => {
    const income = games[id].income(settle(id, s, c))
    return { label: c.label, base: s.cash + c.once, income, cash: s.cash + c.once + time * income }
  })
  const high = Math.max(...rows.map((r) => r.cash))
  const [first, second] = rows
  const gap = second.income - first.income
  const cross = gap > 0 ? Math.floor((first.base - second.base) / gap) + 1 : 0
  return (
    <div className="forecast">
      <h3>{id === 'relay' ? '六成的大車隊，還是自己的小車隊？' : '要過多久，分潤才會超過一次收清？'}</h3>
      <p>假設簽約後不再接新生意。拖動時間，比較同一天手上會有多少錢。</p>
      <output>{time === 0 ? '簽約當下' : time + ' ' + unit + '後'}</output>
      <input
        aria-label="往後推算時間"
        type="range"
        min={0}
        max={max}
        value={time}
        onChange={(e) => setTime(Number(e.target.value))}
      />
      <div className="ticks">
        <span>今天</span>
        <span>
          {max} {unit}
        </span>
      </div>
      {rows.map((r, i) => (
        <div className={'row' + (r.cash === high ? ' leading' : '')} key={i}>
          <b>
            {'ABC'[i]} {r.label}
          </b>
          <strong>{money(r.cash)}</strong>
          <div style={{ width: (r.cash / high) * 100 + '%' }} />
          <small>
            簽約時 {money(r.base)} ＋ 每{unit} {money(r.income)}
          </small>
        </div>
      ))}
      <p>
        {id === 'relay'
          ? '大車隊先分走四成，小車隊得靠自己慢慢擴張。比較每晚實際分到的金額，再看看股權的代價。'
          : cross > 0
            ? '以目前規模，第 ' + cross + ' ' + unit + '起，B 的現金會超過 A。'
            : '目前的分潤追不上買斷金。'}{' '}
        試算不會改變進度。
      </p>
    </div>
  )
}
