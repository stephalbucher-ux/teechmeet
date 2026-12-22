import { useEffect, useState } from 'react'
import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { api } from './lib/api'
import type { SessionInfo } from './lib/types'
import { resetDemo } from './lib/demoApi'
import { canOffer } from './lib/install'
import InstallCard from './components/InstallCard'
import Home from './pages/Home'
import TeacherLogin from './pages/TeacherLogin'
import ParentLogin from './pages/ParentLogin'
import TeacherDashboard from './pages/TeacherDashboard'
import ParentDashboard from './pages/ParentDashboard'
import Privacy from './pages/Privacy'
import NewPassword from './pages/NewPassword'

export default function App() {
  const [session, setSession] = useState<SessionInfo | null | undefined>(undefined)
  const [recoveryDone, setRecoveryDone] = useState(false)
  const [installAsked, setInstallAsked] = useState(false)

  useEffect(() => {
    api.getSession().then(setSession)
    return api.onSessionChange(setSession)
  }, [])

  if (session === undefined) return <div className="loading">Chargement…</div>

  const recovering = Boolean(session && api.isPasswordRecovery() && !recoveryDone)

  return (
    <HashRouter>
      {api.demo && (
        <div className="demo-banner">
          🎈 Mode démonstration : les données sont fictives et restent dans votre navigateur.{' '}
          <button className="link" onClick={() => { resetDemo(); location.reload() }}>Réinitialiser la démo</button>
        </div>
      )}
      <header className="topbar">
        <Link to="/" className="logo"><span className="logo-apple">🍎</span><span>Teach<b>meet</b></span></Link>
        {session && (
          <div className="who">
            <span className="hide-sm">{session.role === 'teacher' ? `👩‍🏫 ${session.name ?? session.email}` : `👨‍👩‍👧 ${session.email}`}</span>
            <button className="btn small ghost" onClick={() => api.signOut()}>Se déconnecter</button>
          </div>
        )}
      </header>
      <main>
        {recovering ? <NewPassword onDone={() => setRecoveryDone(true)} /> : (
        <Routes>
          <Route path="/" element={session ? <Navigate to={session.role === 'teacher' ? '/prof' : '/parent'} /> : <Home />} />
          <Route path="/prof/connexion" element={session?.role === 'teacher' ? <Navigate to="/prof" /> : <TeacherLogin />} />
          <Route path="/parent/connexion" element={session?.role === 'parent' ? <Navigate to="/parent" /> : <ParentLogin />} />
          <Route path="/prof" element={session?.role === 'teacher' ? <TeacherDashboard /> : <Navigate to="/prof/connexion" />} />
          <Route path="/parent" element={session?.role === 'parent' ? <ParentDashboard email={session.email} /> : <Navigate to="/parent/connexion" />} />
          <Route path="/confidentialite" element={<Privacy />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        )}
      </main>
      <footer className="footer">
        <span>✏️ Teachmeet · gratuit et sans publicité · version du {__APP_VERSION__}</span>
        <Link to="/confidentialite">Données personnelles</Link>
        {canOffer && <button className="link" onClick={() => setInstallAsked(true)}>Installer l'appli</button>}
      </footer>
      {canOffer && !recovering && <InstallCard asked={installAsked} onClose={() => setInstallAsked(false)} />}
    </HashRouter>
  )
}
