import { useEffect, useRef } from 'react'
import { games, type Id, type State } from './engine'
import dawn from '../../dawn/cover.png'
import relay from '../../relay/cover.png'
import echo from '../../echo/cover.png'
import kitchen from '../../dawn/scenes.png'
import roads from '../../relay/scenes.png'
import studio from '../../echo/scenes.png'

const covers = { dawn, relay, echo }
const scenes = { dawn: kitchen, relay: roads, echo: studio }

export function Art({ id, index = 0 }: { id: Id; index?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')
    if (!ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rain = id === 'relay' && (index === 0 || index === 1)
    const dots = Array.from({ length: rain ? 175 : 44 }, () => [Math.random(), Math.random(), Math.random()])
    let frame = 0
    function draw(t: number) {
      const w = canvas.width,
        h = canvas.height
      ctx!.clearRect(0, 0, w, h)
      for (const [x, y, z] of dots) {
        ctx!.fillStyle = rain ? '#adeaff' : id === 'dawn' ? '#ffde8e' : '#ffd9fa'
        ctx!.globalAlpha = rain ? z * 0.55 : 0.31 + 0.28 * Math.sin(t * 0.002 + x * 8)
        const dy = (y + (rain ? t * 0.0009 : -t * 0.000045) * (z + 0.5)) % 1
        const dx = (x + (rain ? -dy * 0.085 : 0.03 * Math.sin(6 * dy + x * 7)) + 1) % 1
        if (rain) {
          for (let j = 0; j < 4; j++) ctx!.fillRect(w * dx - j, h * dy + j * 5, 1 + z, 5)
        } else ctx!.fillRect(w * dx, (h * (dy + 1)) % h, 2 + z * 3, 2 + z * 3)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [id, index])
  return (
    <div className="art" aria-hidden="true">
      {index === 0 ? (
        <img src={covers[id]} alt="" />
      ) : (
        <div className={'atlas tile' + index} style={{ backgroundImage: 'url(' + scenes[id] + ')' }} />
      )}
      <canvas width="1280" height="720" ref={ref} />
    </div>
  )
}

export function Flow({ id, s }: { id: Id; s: State }) {
  const count =
    id === 'dawn'
      ? Math.min(s.clients, s.presses * 2)
      : id === 'relay'
        ? Math.min(s.shops, (s.riders * s.batch) / 2)
        : s.spots
  return (
    <div className="flow">
      <svg viewBox="0 0 360 62" aria-hidden="true">
        {id === 'echo' ? (
          Array.from({ length: 64 }, (_, i) => (
            <rect
              key={i}
              x={4 + i * 5.55}
              y={31 - (6 + Math.sin(i * 31) ** 2 * 18)}
              width="3.3"
              height={12 + Math.sin(i * 31) ** 2 * 36}
              fill={i < Math.max(3, count * 0.55) ? 'currentColor' : '#fff6'}
              style={{ animationDelay: -i * 0.174 + 's' }}
            />
          ))
        ) : id === 'relay' ? (
          <>
            {[0, 1, 2].map((j) => (
              <g key={j} opacity={count > j * 5 ? 1 : 0.32}>
                <path
                  d={
                    [
                      'M5 29H82L102 9H269L289 29H355',
                      'M5 29H50L74 53H223L247 29H355',
                      'M5 29H140L160 49H297L317 29H355',
                    ][j]
                  }
                  fill="none"
                  stroke={count > j * 5 ? 'currentColor' : 'white'}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                {Array.from({ length: 6 }, (_, i) => (
                  <circle
                    key={i}
                    cx={j === 0 ? 105 + i * 32 : j === 1 ? 78 + i * 28 : 166 + i * 25}
                    cy={[9, 53, 49][j]}
                    r="4"
                    fill={i + j * 5 < count ? 'currentColor' : '#777'}
                  />
                ))}
              </g>
            ))}
          </>
        ) : (
          Array.from({ length: 9 }, (_, i) => (
            <g
              key={i}
              transform={'translate(' + (i * 40 + 3) + ',12)'}
              opacity={i < count ? 1 : 0.29}
              fill={i < count ? 'currentColor' : 'white'}
            >
              <path d="M1 13L5 2H28L32 13V17H1ZM4 19H29V36H4Z" />
              <path d="M8 22H16V29H8ZM20 22H26V36H20ZM7 5H10V13H7ZM15 5H18V13H15ZM23 5H26V13H23Z" fill="#1a1b24" />
            </g>
          ))
        )}
      </svg>
      <div className="metrics">
        {games[id].metrics(s).map(([key, value]) => (
          <span key={key}>
            {key}
            <b>{value}</b>
          </span>
        ))}
      </div>
    </div>
  )
}
