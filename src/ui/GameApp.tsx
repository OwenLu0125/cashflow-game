import { useCallback, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { Backdrop } from './art/Backdrop'
import { GameButton } from './components/GameButton'
import { useGame } from './game/useGame'
import { useAnimSpeed } from './hooks/useAnimSpeed'
import { EndScreen } from './screens/EndScreen'
import { PlayingTable } from './screens/PlayingTable'
import { ProfessionSelect } from './screens/ProfessionSelect'
import { TitleScreen } from './screens/TitleScreen'

export function GameApp() {
  const { view, beforeSettlement, actions, replacePreview, saveStatus, saveConflict } = useGame()
  const [selecting, setSelecting] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [onboarding, setOnboarding] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const { speed, cycleSpeed } = useAnimSpeed()

  const finishSettlement = useCallback(() => setShowResult(true), [])
  function startNew() {
    if (saveStatus === 'ready') setConfirming(true)
    else setSelecting(true)
  }
  function exit(playAgain: boolean) {
    actions.quit()
    setSelecting(playAgain)
    setShowResult(false)
  }

  return <MotionConfig reducedMotion="user">
    <Backdrop/>
    {saveConflict && <div className="title-save-prompt save-conflict">
      <p role="status" data-testid="save-conflict-notice">另一個分頁有較新的進度，請重新載入</p>
      <GameButton id="btn-save-conflict-reload" onClick={() => window.location.reload()}>重新載入</GameButton>
    </div>}
    {view ? view.status.kind === 'playing' || (beforeSettlement && view.lastSettlement && !showResult)
      ? <PlayingTable liveView={view} beforeSettlement={beforeSettlement} actions={actions} preview={replacePreview}
        onboarding={onboarding} speed={speed} cycleSpeed={cycleSpeed}
        onSettlementDismiss={view.status.kind === 'playing' ? undefined : finishSettlement}/>
      : <EndScreen view={view} again={() => exit(true)} title={() => exit(false)} instant={!speed}/>
      : selecting ? <ProfessionSelect back={() => setSelecting(false)} choose={(id) => { setOnboarding(true); actions.newGame(id) }}/>
        : <TitleScreen start={startNew} confirming={confirming}
          confirm={() => { setConfirming(false); setSelecting(true) }} cancel={() => setConfirming(false)}
          resume={saveStatus === 'ready' ? () => { setConfirming(false); setOnboarding(false); actions.continueGame() } : undefined}
          dismissNotice={saveStatus === 'invalid' ? actions.dismissSaveNotice : undefined}
          scenario={(id) => { setConfirming(false); setOnboarding(false); actions.loadScenario(id) }}/>}
  </MotionConfig>
}
