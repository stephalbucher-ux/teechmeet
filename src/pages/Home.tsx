import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <div className="home">
      <section className="hero">
        <h1>Les rendez-vous <span className="hl-yellow">parents</span>-<span className="hl-blue">enseignants</span>,<br />simples comme bonjour&nbsp;!</h1>
        <p>L'enseignant ouvre ses créneaux, les familles choisissent celui qui leur convient. Confirmation et rappel par mail, ajout à l'agenda du téléphone en un clic.</p>
      </section>
      <div className="doors">
        <Link to="/prof/connexion" className="door door-teacher">
          <span className="door-emoji">👩‍🏫</span>
          <h2>Je suis enseignant(e)</h2>
          <p>J'importe ma classe et j'ouvre mes créneaux.</p>
          <span className="btn coral">Espace enseignant →</span>
        </Link>
        <Link to="/parent/connexion" className="door door-parent">
          <span className="door-emoji">👨‍👩‍👧</span>
          <h2>Je suis parent</h2>
          <p>Je choisis un créneau pour rencontrer l'enseignant(e) de mon enfant.</p>
          <span className="btn blue">Espace parents →</span>
        </Link>
      </div>
      <div className="steps">
        <div className="step"><span className="num n1">1</span><b>Import de la classe</b><p>Depuis un simple fichier Excel.</p></div>
        <div className="step"><span className="num n2">2</span><b>Ouverture des créneaux</b><p>En quelques clics dans le calendrier.</p></div>
        <div className="step"><span className="num n3">3</span><b>Réservation des familles</b><p>Avec leur adresse mail, sans mot de passe à retenir.</p></div>
        <div className="step"><span className="num n4">4</span><b>Rappel la veille</b><p>Par mail, pour les parents et l'enseignant.</p></div>
      </div>
    </div>
  )
}
