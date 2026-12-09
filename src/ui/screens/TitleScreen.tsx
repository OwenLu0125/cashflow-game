import { SCENARIOS } from '../game/useGame'
import type { ScenarioId } from '../game/useGame'
import { ProfessionArt } from '../art/ProfessionArt'
import { GameButton } from '../components/GameButton'

export function TitleScreen({ start, scenario }: { start: () => void; scenario: (id: ScenarioId) => void }) {
  return <main className="title-screen">
    <div className="title-sign">
      <ProfessionArt id="receipt"/>
      <h1>Cashflow Quest</h1>
      <p>夜市現金流冒險</p>
    </div>
    <GameButton className="primary title-start" id="btn-new-run" onClick={start}>開始新局 <span aria-hidden="true">▶</span></GameButton>
    <section className="scenarios" aria-label="原型／QA 快速場景">
      <h2>原型／QA 快速場景</h2>
      <div>{SCENARIOS.map(({ id, label, blurb }) =>
        <GameButton key={id} id={`btn-scenario-${id}`} onClick={() => scenario(id)}><span title={blurb}>{label}</span></GameButton>)}</div>
    </section>
    <p className="build-tag">Sprint 1 垂直切片開發中。</p>
  </main>
}
