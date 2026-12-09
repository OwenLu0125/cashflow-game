import { useCallback, useState } from 'react'
import { MotionConfig } from 'motion/react'
import { Backdrop } from './art/Backdrop'
import { useGame } from './game/useGame'
import { useAnimSpeed } from './hooks/useAnimSpeed'
import { EndScreen } from './screens/EndScreen'
import { PlayingTable } from './screens/PlayingTable'
import { ProfessionSelect } from './screens/ProfessionSelect'
import { TitleScreen } from './screens/TitleScreen'

export function GameApp() {
  const { view, beforeSettlement, actions, replacePreview } = useGame()
  const [selecting, setSelecting] = useState(false)
  const [onboarding, setOnboarding] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const { speed, cycleSpeed } = useAnimSpeed()

  const finishSettlement = useCallback(() => setShowResult(true), [])
  function exit(select: boolean) { actions.quit(); setSelecting(select); setShowResult(false) }

  return <MotionConfig reducedMotion="user">
    <Backdrop/>
    {view ? view.status.kind === 'playing' || (view.lastSettlement && !showResult)
      ? <PlayingTable liveView={view} beforeSettlement={beforeSettlement} actions={actions} preview={replacePreview}
        onboarding={onboarding} speed={speed} cycleSpeed={cycleSpeed}
        onSettlementDismiss={view.status.kind === 'playing' ? undefined : finishSettlement}/>
      : <EndScreen view={view} again={() => exit(true)} title={() => exit(false)} instant={!speed}/>
      : selecting ? <ProfessionSelect back={() => setSelecting(false)} choose={(id) => { setOnboarding(true); actions.newGame(id) }}/>
        : <TitleScreen start={() => setSelecting(true)} scenario={(id) => { setOnboarding(false); actions.loadScenario(id) }}/>}
  </MotionConfig>
}
