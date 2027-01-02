import { useT } from '../lib/settings'

// PokiPoki's own read mark: one bud while a message is only sent, two open sakura once it has been read.
const PETAL = 'M8 8C5.6 6.6 4.6 3.9 5.9 2.1L8 3.4l2.1-1.3C11.4 3.9 10.4 6.6 8 8Z'
const Flower = () => (
  <>{[0, 72, 144, 216, 288].map((a) => <path key={a} d={PETAL} transform={`rotate(${a} 8 8)`} />)}<circle cx="8" cy="8" r="1.5" /></>
)

export default function Ticks({ read }: { read: boolean }) {
  const t = useT()
  const label = read ? t('Dibaca', 'Read') : t('Terkirim', 'Sent')
  return (
    <svg className={`ticks ${read ? 'read' : ''}`} viewBox={read ? '0 0 31 16' : '0 0 16 16'} role="img" aria-label={label}>
      <g><Flower /></g>
      {read && <g transform="translate(15 0)"><Flower /></g>}
    </svg>
  )
}
