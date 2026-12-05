import { useState } from 'react'
import { api } from '../lib/api'
import { DEMO_PARENT_EMAIL } from '../lib/demoApi'

export default function ParentLogin() {
  const [email, setEmail] = useState(api.demo ? DEMO_PARENT_EMAIL : '')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { await api.parentSendCode(email); setStep('code') } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { await api.parentVerifyCode(email, code) } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="auth card parent">
      <div className="auth-emoji">👨‍👩‍👧</div>
      <h1>Espace parents</h1>
      {step === 'email' ? (
        <form onSubmit={send}>
          <p>Saisissez l'adresse mail que vous avez donnée à l'école. Nous vous envoyons un <b>code de connexion</b> : pas de mot de passe à retenir.</p>
          <label className="field">Adresse mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
          {api.demo && <p className="demo-note">Démo : utilisez {DEMO_PARENT_EMAIL} (parents de Léo et Zoé Dupont).</p>}
          {error && <p className="error">{error}</p>}
          <button className="btn blue full" disabled={busy}>{busy ? 'Envoi…' : 'Recevoir mon code'}</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p>📬 Si cette adresse est connue de l'école, un code vient d'être envoyé à <b>{email}</b>. Pensez à regarder dans les indésirables.</p>
          <label className="field">Code reçu par mail<input className="code-input" inputMode="numeric" autoComplete="one-time-code" required={!api.demo} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} maxLength={10} placeholder="123456" /></label>
          {api.demo && <p className="demo-note">Démo : n'importe quel code fonctionne.</p>}
          {error && <p className="error">{error}</p>}
          <button className="btn blue full" disabled={busy}>{busy ? 'Vérification…' : 'Me connecter'}</button>
          <button type="button" className="link" onClick={() => { setStep('email'); setCode('') }}>Changer d'adresse ou renvoyer un code</button>
        </form>
      )}
    </div>
  )
}
