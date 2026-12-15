import { useState } from 'react'
import { api } from '../lib/api'

/** Formulaire « nouveau mot de passe » (paramètres enseignant et retour du lien reçu par mail). */
export default function PasswordForm({ onDone, submitLabel = 'Enregistrer le nouveau mot de passe' }: { onDone?: () => void; submitLabel?: string }) {
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setOk(false)
    if (pw.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (pw !== pw2) return setError('Les deux mots de passe ne sont pas identiques.')
    setBusy(true)
    try {
      await api.changePassword(pw)
      setPw(''); setPw2(''); setOk(true)
      onDone?.()
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit}>
      <label className="field">Nouveau mot de passe<input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" placeholder="8 caractères minimum" /></label>
      <label className="field">Confirmer le mot de passe<input type="password" required minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>
      {error && <p className="error">{error}</p>}
      {ok && <p className="success">✅ Mot de passe modifié. Utilisez-le à votre prochaine connexion.</p>}
      <button className="btn coral full" disabled={busy}>{busy ? '…' : submitLabel}</button>
    </form>
  )
}
