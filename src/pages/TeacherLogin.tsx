import { useState } from 'react'
import { api } from '../lib/api'
import PasswordInput from '../components/PasswordInput'

export default function TeacherLogin() {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [school, setSchool] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setInfo('')
    try {
      if (mode === 'login') await api.teacherSignIn(email, password)
      else if (mode === 'forgot') {
        await api.teacherSendResetLink(email)
        setInfo('📬 Si un compte existe avec cette adresse, un mail vient de partir. Cliquez sur le lien qu’il contient pour choisir un nouveau mot de passe (pensez à regarder dans les indésirables).')
      } else {
        const r = await api.teacherSignUp({ email, password, name, school, code })
        if (r.needsConfirmation) setInfo('Compte créé ! Cliquez sur le lien reçu par mail pour l’activer, puis connectez-vous.')
      }
    } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="auth card">
      <div className="auth-emoji">👩‍🏫</div>
      <h1>Espace enseignant</h1>
      <div className="tabs">
        <button className={mode !== 'signup' ? 'active' : ''} onClick={() => setMode('login')}>Se connecter</button>
        <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Créer mon compte</button>
      </div>
      {api.demo && <p className="demo-note">Démo : cliquez simplement sur le bouton, aucun identifiant n'est vérifié.</p>}
      <form onSubmit={submit}>
        {mode === 'signup' && (
          <>
            <label className="field">Nom affiché aux parents<input required={!api.demo} value={name} onChange={(e) => setName(e.target.value)} placeholder="Mme Martin" /></label>
            <label className="field">École<input value={school} onChange={(e) => setSchool(e.target.value)} placeholder="École des Tilleuls" /></label>
            <label className="field">Code établissement<input required={!api.demo} value={code} onChange={(e) => setCode(e.target.value)} placeholder="donné par la direction" /></label>
          </>
        )}
        <label className="field">Adresse mail<input type="email" required={!api.demo} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        {mode !== 'forgot' && <PasswordInput label="Mot de passe" required={!api.demo} minLength={api.demo ? 0 : 8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
        {mode === 'forgot' && <p>Indiquez l’adresse mail de votre compte : vous recevrez un lien pour choisir un nouveau mot de passe.</p>}
        {error && <p className="error">{error}</p>}
        {info && <p className="success">{info}</p>}
        <button className="btn coral full" disabled={busy}>{busy ? '…' : mode === 'login' ? 'Me connecter' : mode === 'forgot' ? 'Recevoir le lien par mail' : 'Créer mon compte'}</button>
      </form>
      {mode === 'login' && <p className="center"><button className="link" onClick={() => { setMode('forgot'); setError(''); setInfo('') }}>Mot de passe oublié&nbsp;?</button></p>}
      {mode === 'forgot' && <p className="center"><button className="link" onClick={() => { setMode('login'); setError(''); setInfo('') }}>← Retour à la connexion</button></p>}
    </div>
  )
}
