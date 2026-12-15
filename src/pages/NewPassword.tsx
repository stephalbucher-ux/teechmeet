import PasswordForm from '../components/PasswordForm'

/** Affichée quand l'enseignant arrive depuis le lien « mot de passe oublié » reçu par mail. */
export default function NewPassword({ onDone }: { onDone: () => void }) {
  return (
    <div className="auth card">
      <div className="auth-emoji">🔑</div>
      <h1>Nouveau mot de passe</h1>
      <p>Choisissez votre nouveau mot de passe Teachmeet.</p>
      <PasswordForm onDone={() => setTimeout(onDone, 1500)} />
    </div>
  )
}
