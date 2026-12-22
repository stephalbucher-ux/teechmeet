import { useState } from 'react'
import { isInstalled, isPhone, isSnoozed, platform, promptInstall, snooze, useCanPrompt, type Platform } from '../lib/install'

const STEPS: Record<Platform, string[]> = {
  ios: [
    'Touchez le bouton Partager (un carré avec une flèche vers le haut). S’il n’est pas visible, touchez d’abord « ••• ».',
    'Choisissez « Sur l’écran d’accueil ».',
    'Touchez « Ajouter ».',
  ],
  'ios-in-app': ['Ouvrez cette page dans Safari : l’installation n’est pas possible depuis cette application.'],
  android: [
    'Ouvrez le menu du navigateur (⋮ ou ☰).',
    'Choisissez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
  ],
  'android-in-app': ['Ouvrez cette page dans Chrome : l’installation n’est pas possible depuis cette application.'],
  'mac-safari': ['Dans la barre de menus, ouvrez « Fichier ».', 'Choisissez « Ajouter au Dock ».'],
  desktop: [
    'Ouvrez cette page dans Chrome ou Edge.',
    'Cliquez sur l’icône d’installation, à droite dans la barre d’adresse.',
  ],
}

/** `asked` : la personne a cliqué sur « Installer l'appli » en bas de page. */
export default function InstallCard({ asked, onClose }: { asked: boolean; onClose: () => void }) {
  const canPrompt = useCanPrompt()
  const [closed, setClosed] = useState(() => isSnoozed() || isInstalled())
  const [showSteps, setShowSteps] = useState(false)

  // Sur ordinateur, on attend que le navigateur soit prêt ; sur téléphone, on propose tout de suite.
  if (!asked && (closed || !(isPhone || canPrompt))) return null

  const close = () => { setClosed(true); setShowSteps(false); onClose() }
  const later = () => { snooze(); close() }
  const install = async () => {
    if (!canPrompt) return setShowSteps(true)
    if (await promptInstall()) close()
    else later()
  }
  const steps = showSteps && !canPrompt

  return (
    <aside className="install" aria-label="Installer Teachmeet">
      <img src="./icons/icon-192.png" alt="" width={56} height={56} />
      <div className="install-body">
        <b>Installer Teachmeet {isPhone ? 'sur votre téléphone' : 'sur votre ordinateur'}&nbsp;?</b>
        {steps ? (
          <>
            <ol>{STEPS[platform].map((s) => <li key={s}>{s}</li>)}</ol>
            {platform === 'ios' && <p>Vous vous connecterez une fois dans l’appli.</p>}
          </>
        ) : <p>Retrouvez vos rendez-vous en un geste. C’est gratuit.</p>}
        <div className="row gap wrap">
          {!steps && <button className="btn small coral" onClick={install}>Installer</button>}
          <button className="btn small ghost" onClick={later}>{steps ? 'Fermer' : 'Plus tard'}</button>
        </div>
      </div>
    </aside>
  )
}
