import { useState } from 'react'
import { rpc } from '../lib/supabase'
import { useT } from '../lib/settings'
import { Loading, ErrorBox, Empty, useAsync, errorText } from '../components/ui'

type Report = { id: number; message_id: number; body: string; sender_name: string; sender_uid: string; private: boolean; reporter_name: string; created_at: string }

export default function AdminReports() {
  const t = useT()
  const list = useAsync(() => rpc<Report[]>('list_reports'))
  const [error, setError] = useState('')
  const act = async (id: number, action: 'dismiss' | 'delete' | 'mute') => {
    try { await rpc('resolve_report', { p_id: id, p_action: action }); list.reload() } catch (e) { setError(errorText(e)) }
  }
  return (
    <>
      {error && <ErrorBox error={error} />}
      {list.error ? <ErrorBox error={list.error} retry={list.reload} /> : !list.data ? <Loading /> : list.data.length === 0 ? <Empty icon="flag-duotone" title={t('Tidak ada laporan', 'No reports')} /> :
        list.data.map((r) => (
          <div className="card stack tight" key={r.id}>
            <b>{r.sender_name} <small className="muted">UID {r.sender_uid}</small></b>
            <p className="quote">{r.body}</p>
            <small className="muted">{r.private ? t('Pesan pribadi', 'Direct message') : t('Obrolan global', 'Global chat')} · {t('dilaporkan oleh', 'reported by')} {r.reporter_name}</small>
            <div className="row wrap">
              <button className="btn small" onClick={() => act(r.id, 'dismiss')}>{t('Abaikan', 'Dismiss')}</button>
              <button className="btn small" onClick={() => act(r.id, 'delete')}>{t('Hapus pesan', 'Delete')}</button>
              <button className="btn small danger" onClick={() => act(r.id, 'mute')}>{t('Hapus + bisukan 24 jam', 'Delete + mute 24h')}</button>
            </div>
          </div>))}
    </>
  )
}
