import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

const easeOutExpo = (progress: number) => progress === 1 ? 1 : 1 - 2 ** (-10 * progress)

export function RollingNumber({ value, format, id, instant = false, duration = 0.75, initialValue = value }: {
  value: number
  format: (value: number) => string
  id?: string
  instant?: boolean
  duration?: number
  initialValue?: number
}) {
  const reduced = useReducedMotion()
  const current = useRef(initialValue)
  const [display, setDisplay] = useState(initialValue)
  useEffect(() => {
    if (reduced || instant) {
      current.current = value
      return
    }
    const animation = animate(current.current, value, {
      duration,
      ease: easeOutExpo,
      onUpdate: (next) => { current.current = next; setDisplay(Math.round(next)) },
    })
    return () => animation.stop()
  }, [value, reduced, instant, duration])
  return <span className="number" data-testid={id} data-value={value}>{format(reduced || instant ? value : display)}</span>
}
