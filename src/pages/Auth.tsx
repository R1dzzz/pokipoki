import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { go } from '../lib/router'
import { useT } from '../lib/settings'
import { Page, Tabs, ErrorBox } from '../components/ui'

export default function Auth() {
  const t = useT()
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [name, setName] = useState('')
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [info, setInfo] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setInfo('')
    const redirect = location.origin
    const res = mode === 'in' ? await supabase.auth.signInWithPassword({ email, password })
      : mode === 'up' ? await supabase.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: redirect } })
      : await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect })
    setBusy(false)
    if (res.error) {
      const known: Record<string, string> = {
        'Invalid login credentials': t('Email atau kata sandi salah.', 'Wrong email or password.'),
        'Email not confirmed': t('Email belum dikonfirmasi. Cek kotak masuk Anda.', 'Email not confirmed yet. Check your inbox.'),
        'User already registered': t('Email ini sudah terdaftar. Silakan masuk.', 'This email is already registered. Sign in instead.'),
      }
      return setError(known[res.error.message] ?? res.error.message)
    }
    if (mode === 'reset') return setInfo(t('Tautan atur ulang sudah dikirim.', 'Reset link sent.'))
    if (mode === 'up' && !(res.data as { session: unknown }).session) return setInfo(t('Cek email Anda untuk konfirmasi, lalu masuk.', 'Check your email to confirm, then sign in.'))
    go('/')
  }
  return (
    <Page title={mode === 'up' ? t('Buat akun', 'Create account') : t('Masuk', 'Sign in')} back="/">
      {mode !== 'reset' && <Tabs value={mode} onChange={setMode} items={[['in', t('Masuk', 'Sign in')], ['up', t('Daftar', 'Sign up')]]} />}
      <form onSubmit={submit} className="card stack">
        {mode === 'up' && <label>{t('Nama tampilan', 'Display name')}<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={24} /></label>}
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></label>
        {mode !== 'reset' && <label>{t('Kata sandi (minimal 8 karakter)', 'Password (8+ characters)')}<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></label>}
        {error && <ErrorBox error={error} />}
        {info && <div className="notice">{info}</div>}
        <button className="btn primary big" disabled={busy}>{busy ? '…' : mode === 'up' ? t('Daftar', 'Sign up') : mode === 'in' ? t('Masuk', 'Sign in') : t('Kirim tautan', 'Send link')}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'reset' ? 'in' : 'reset')}>{mode === 'reset' ? t('Kembali', 'Back') : t('Lupa kata sandi?', 'Forgot password?')}</button>
      </form>
    </Page>
  )
}
