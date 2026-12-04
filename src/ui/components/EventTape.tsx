import type { LogEntry } from '../game/engine'

export function EventTape({ log }: { log: LogEntry[] }) {
  return <div className="event-tape" aria-label="事件紀錄">
    <b>交易紀錄</b><ol>{[...log].sort((a, b) => b.id - a.id).map((entry) =>
      <li key={entry.id} className={entry.tone}>第 {entry.turn} 月 · {entry.text}</li>)}</ol>
  </div>
}
