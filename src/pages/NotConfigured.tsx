import { OFFICIAL_URL } from '../lib/config'

export default function NotConfigured() {
  return (
    <main>
      <div className="auth card">
        <div className="auth-emoji">🧭</div>
        <h1>Ce n’est pas la bonne adresse</h1>
        <p>Ce site n’est pas relié à Teachmeet : vos comptes et vos rendez-vous n’y sont pas.</p>
        <p className="center"><a className="btn coral" href={`${OFFICIAL_URL}/${window.location.hash}`}>Aller sur Teachmeet</a></p>
      </div>
    </main>
  )
}
