import { useEffect, useState } from 'react'
import { rpc } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import Icon from './Icon'

export type CheckinState = { day: string; claimed_today: boolean; step: number; rewards: { step: number; claimed: boolean; diamonds: number; item: string | null }[] }

/** One slim row on the home screen, only while today's reward is waiting. */
export default function CheckinCard() {
  const t = useT()
  const [state, setState] = useState<CheckinState | null>(null)
  useEffect(() => {
    let live = true
    rpc<CheckinState>('checkin_state').then((s) => live && setState(s)).catch(() => {})
    return () => { live = false }
  }, [])
  if (!state || state.claimed_today) return null
  return (
    <button className="card row checkin-card" onClick={() => go('/checkin')}>
      <Icon name="calendar-check-duotone" size={30} />
      <span className="grow thread"><b>{t('Check-in hari ke', 'Check-in day')} {state.step}</b><small className="muted">{t('Hadiah hari ini belum diklaim', 'Today’s reward is waiting')}</small></span>
      <span className="btn primary small">{t('Klaim', 'Claim')}</span>
    </button>
  )
}
