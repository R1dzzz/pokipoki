import type { CSSProperties } from 'react'

/** A handful of particles. Positions are fixed per index, and CSS only moves transform and opacity. */
export default function Sparks({ type, n }: { type: string; n: number }) {
  return (
    <i className={`sparks ${type}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <b key={i} style={{ '--x': `${(i * 37 + 9) % 100}%`, '--y': `${(i * 53 + 17) % 100}%`, '--d': `-${((i * 0.73) % 5).toFixed(2)}s`, '--t': `${(3 + ((i * 13) % 30) / 10).toFixed(1)}s`, '--s': `${3 + ((i * 7) % 5)}px` } as CSSProperties} />)}
    </i>
  )
}
