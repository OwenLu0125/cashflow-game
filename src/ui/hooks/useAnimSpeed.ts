import { useState } from 'react'

export function useAnimSpeed() {
  const [speed, setSpeed] = useState(() => {
    try {
      const preference = localStorage.getItem('cq.animSpeed')
      return preference === '2' ? 2 : preference === 'instant' ? 0 : 1
    } catch { return 1 }
  })
  function cycleSpeed() {
    const next = speed === 1 ? 2 : speed === 2 ? 0 : 1
    setSpeed(next)
    try { localStorage.setItem('cq.animSpeed', next ? String(next) : 'instant') } catch { /* Session preference still works. */ }
  }
  return { speed, cycleSpeed }
}
