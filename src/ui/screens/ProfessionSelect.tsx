import { Tutorial } from '../tutorial/Tutorial'
import { classic } from '../tutorial/classic'
import { useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PROFESSIONS } from '../game/viewModel'
import { ProfessionArt } from '../art/ProfessionArt'
import { GameButton } from '../components/GameButton'
import { money, signed } from '../format'
import { useHotkeys } from '../hooks/useHotkeys'

export function ProfessionSelect({ choose, back }: { choose: (id: string) => void; back: () => void }) {
  const [selected, setSelected] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const reduced = useReducedMotion()
  useHotkeys((key, target) => {
    if (key === 'escape') { back(); return true }
    if (key === 'arrowleft' || key === 'arrowright') {
      const next = (selected + (key === 'arrowleft' ? -1 : 1) + PROFESSIONS.length) % PROFESSIONS.length
      buttons.current[next]?.focus()
      return true
    }
    const index = ['1', '2', '3'].indexOf(key)
    if (index >= 0 || (key === 'enter' && !target.closest('button'))) {
      choose(PROFESSIONS[index >= 0 ? index : selected].id)
      return true
    }
  })
  return <main className="profession-screen">
    <Tutorial course={classic}/>
    <GameButton id="btn-back" onClick={back}>← 回標題</GameButton>
    <h1>選擇你的職業</h1>
    <div className="profession-grid">
      {PROFESSIONS.map((profession, index) => <motion.button type="button" key={profession.id}
        className="receipt profession-card" data-testid={`profession-${profession.id}`}
        ref={(element) => { buttons.current[index] = element }} autoFocus={index === 0}
        onFocus={() => setSelected(index)} onClick={() => choose(profession.id)} whileTap={reduced ? undefined : { scale: 0.97 }}>
        <span className="profession-band"><kbd>{index + 1}</kbd>{profession.difficulty}</span>
        <ProfessionArt id={profession.id}/>
        <strong>{profession.name}</strong>
        <span>起始現金 <b>{money(profession.startingCash)}</b></span>
        <span>每月薪資 <b>{signed(profession.salary)}</b></span>
        {profession.expenses.map((line) => <span key={line.id}>{line.label}<b>{signed(-line.amount)}</b></span>)}
        <span className="perk">{profession.perk}</span>
      </motion.button>)}
    </div>
  </main>
}
