import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

export function RollingNumber({ value, format, id, instant = false }: {
  value: number
  format: (value: number) => string
  id?: string
  instant?: boolean
}) {
  const reduced = useReducedMotion()
  const current = useRef(value)
  const [display, setDisplay] = useState(value)
  useEffect(() => {
    if (reduced || instant) {
      current.current = value
      return
    }
    const animation = animate(current.current, value, {
      duration: 0.75,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (next) => { current.current = next; setDisplay(Math.round(next)) },
    })
    return () => animation.stop()
  }, [value, reduced, instant])
  return <span className="number" data-testid={id} data-value={value}>{format(reduced || instant ? value : display)}</span>
}
