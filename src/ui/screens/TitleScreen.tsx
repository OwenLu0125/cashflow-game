import { Tutorial } from '../tutorial/Tutorial'
import { classic } from '../tutorial/classic'
import { SCENARIOS } from '../game/useGame'
import type { ScenarioId } from '../game/useGame'
import { ProfessionArt } from '../art/ProfessionArt'
import { GameButton } from '../components/GameButton'

export function TitleScreen({ start, scenario, resume, dismissNotice, confirming, confirm, cancel }: {
  start: () => void
  scenario: (id: ScenarioId) => void
  resume?: () => void
  dismissNotice?: () => void
  confirming: boolean
  confirm: () => void
  cancel: () => void
}) {
  return <main className="title-screen">
    <div className="title-sign">
      <ProfessionArt id="receipt"/>
      <h1>Cashflow Quest</h1>
      <p>夜市現金流冒險</p>
    </div>
    {dismissNotice && <div className="title-save-prompt">
      <p role="status" data-testid="save-corrupt-notice">存檔無法讀取，請開始新遊戲</p>
      <GameButton onClick={dismissNotice} label="關閉存檔通知">關閉</GameButton>
    </div>}
    <div className="title-actions">
      {resume && <GameButton className="primary title-start" id="btn-continue" onClick={resume}>繼續上一局</GameButton>}
      <GameButton className={resume ? 'title-start' : 'primary title-start'} id="btn-new-run" onClick={start}>開始新局 <span aria-hidden="true">▶</span></GameButton>
    </div>
    <Tutorial course={classic} cover/>
    {confirming && <div className="title-save-prompt" role="group" aria-labelledby="save-overwrite-warning" data-testid="confirm-new-game">
      <p id="save-overwrite-warning">開始新局會覆蓋上一局進度</p>
      <div className="title-actions">
        <GameButton onClick={confirm}>確定</GameButton>
        <GameButton onClick={cancel} autoFocus>取消</GameButton>
      </div>
    </div>}
    <section className="scenarios" aria-label="練習場 · 快速開局">
      <h2>練習場 · 快速開局</h2>
      <div>{SCENARIOS.map(({ id, label, blurb }) =>
        <GameButton key={id} id={`btn-scenario-${id}`} onClick={() => scenario(id)}><span title={blurb}>{label}</span></GameButton>)}</div>
    </section>
    <p className="build-tag">練習不影響正式存檔。隨時從「設定」重看教學。</p>
  </main>
}
