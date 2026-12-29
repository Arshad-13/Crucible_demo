import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { ATTACK_SPACE } from '../sim/attacker.ts'
import { describeRequest, rupees } from '../sim/explain.ts'
import type { Attack } from '../sim/session.ts'
import type { Case, Request } from '../sim/types.ts'

const MARGIN = { top: 12, right: 14, bottom: 46, left: 66 }
const DAY_TICKS = [0, 30, 45, 60, 90, 120]
const AMOUNT_TICKS = [100, 1_000, 10_000]

interface Hover {
  x: number
  y: number
  text: string
}

/** Every recording and attack, placed by day and amount. Shows where the recordings never looked. */
export function RequestMap({
  recordings,
  attacks,
  selected,
  onSelect,
}: {
  recordings: readonly Case[]
  attacks: readonly Attack[]
  selected: Attack | null
  onSelect: (attack: Attack) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 640, height: 400 })
  const [hover, setHover] = useState<Hover | null>(null)

  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [])

  const { width, height } = size
  const plotW = width - MARGIN.left - MARGIN.right
  const plotH = height - MARGIN.top - MARGIN.bottom
  const x = (days: number) => MARGIN.left + (days / ATTACK_SPACE.maxDays) * plotW
  const y = (amount: number) =>
    MARGIN.top + plotH * (1 - Math.log(amount / ATTACK_SPACE.minAmount) / Math.log(ATTACK_SPACE.maxAmount / ATTACK_SPACE.minAmount))

  const nearest = (event: MouseEvent) => {
    const rect = box.current!.getBoundingClientRect()
    const px = event.clientX - rect.left
    const py = event.clientY - rect.top
    let best: { distance: number; request: Request; attack?: Attack } | null = null
    const consider = (request: Request, attack?: Attack) => {
      // Mistakes win ties, because they are the marks people want to read.
      const distance = Math.hypot(x(request.days) - px, y(request.amount) - py) - (attack?.mistake ? 4 : 0)
      if (distance < 16 && (!best || distance < best.distance)) best = { distance, request, attack }
    }
    for (const r of recordings) consider(r.request)
    for (const a of attacks) consider(a.request, a)
    return best as { request: Request; attack?: Attack } | null
  }

  const onMove = (event: MouseEvent) => {
    const hit = nearest(event)
    if (!hit) return setHover(null)
    const kind = hit.attack ? (hit.attack.mistake ? 'Mistake' : 'Attack, code was right') : 'Recording'
    setHover({ x: x(hit.request.days), y: y(hit.request.amount), text: `${kind}: ${describeRequest(hit.request)}` })
  }

  const mistakes = attacks.filter((a) => a.mistake)
  return (
    <figure className="map">
      <figcaption>
        <span className="key">
          <svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" className="dot-recorded" /></svg>
          Recorded request
        </span>
        <span className="key">
          <svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.5" className="dot-passed" /></svg>
          Attack, code was right
        </span>
        <span className="key">
          <svg width="14" height="14" aria-hidden="true"><path d="M2 2 12 12M12 2 2 12" className="dot-mistake" /></svg>
          Attack, code was wrong
        </span>
      </figcaption>
      <div
        ref={box}
        className="map-box"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        onClick={(e) => {
          const hit = nearest(e)
          if (hit?.attack?.mistake) onSelect(hit.attack)
        }}
      >
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Map of requests by day and amount: ${recordings.length} recordings, ${attacks.length} attacks, ${mistakes.length} mistakes. The mistakes are also listed in the table.`}
        >
          {AMOUNT_TICKS.map((t) => (
            <g key={t}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} className="grid" />
              <text x={MARGIN.left - 8} y={y(t) + 5} textAnchor="end">{rupees(t)}</text>
            </g>
          ))}
          {DAY_TICKS.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={MARGIN.top} y2={height - MARGIN.bottom} className="grid" />
              <text x={x(t)} y={height - MARGIN.bottom + 19} textAnchor="middle">{t}</text>
            </g>
          ))}
          <text x={MARGIN.left + plotW / 2} y={height - 6} textAnchor="middle">Days since delivery</text>
          {recordings.map((c, i) => (
            <circle key={i} cx={x(c.request.days)} cy={y(c.request.amount)} r="3.5" className="dot-recorded" />
          ))}
          {attacks.filter((a) => !a.mistake).map((a) => (
            <circle key={a.number} cx={x(a.request.days)} cy={y(a.request.amount)} r="4.5" className="dot-passed" />
          ))}
          {mistakes.map((a) => {
            const cx = x(a.request.days)
            const cy = y(a.request.amount)
            return <path key={a.number} d={`M${cx - 5} ${cy - 5}l10 10m0 -10l-10 10`} className="dot-mistake" />
          })}
          {selected && <circle cx={x(selected.request.days)} cy={y(selected.request.amount)} r="13" className="dot-selected" />}
        </svg>
        {hover && (
          <div className="tip" style={{ left: Math.min(Math.max(hover.x, 110), width - 110), top: hover.y }}>
            {hover.text}
          </div>
        )}
      </div>
    </figure>
  )
}
