// Page d'information RGPD. Les passages entre [crochets] sont à compléter par l'école.
export default function Privacy() {
  return (
    <div className="card prose">
      <h1>🔒 Vos données personnelles</h1>
      <p>Teachmeet sert uniquement à organiser les rendez-vous entre les familles et les enseignants de l'école <b>[nom de l'école]</b>.</p>
      <h2>Quelles données&nbsp;?</h2>
      <ul>
        <li>Nom, prénom et classe de l'élève.</li>
        <li>Adresse(s) mail des parents et, si l'école l'a fourni, un numéro de téléphone.</li>
        <li>Les rendez-vous réservés.</li>
      </ul>
      <h2>Qui les voit&nbsp;?</h2>
      <p>Seul l'enseignant(e) de votre enfant. Les autres familles ne voient jamais qui a réservé un créneau. Les données ne sont ni vendues, ni utilisées à des fins publicitaires.</p>
      <h2>Où sont-elles stockées&nbsp;?</h2>
      <p>Sur des serveurs situés dans l'Union européenne (Supabase, région [Francfort / Paris]). Les mails sont envoyés par Brevo (France).</p>
      <h2>Combien de temps&nbsp;?</h2>
      <p>Jusqu'à la fin de l'année scolaire. Les listes sont supprimées par l'enseignant(e) avant la rentrée suivante.</p>
      <h2>Vos droits</h2>
      <p>Vous pouvez demander à consulter, corriger ou supprimer vos données en écrivant à <b>[adresse de la direction]</b>. Le délégué à la protection des données de l'académie est joignable à <b>[adresse du DPD académique]</b>. Vous pouvez aussi saisir la CNIL (cnil.fr).</p>
      <p className="muted">Responsable du traitement&nbsp;: [direction de l'école]. Base légale&nbsp;: mission d'intérêt public (relations école-familles).</p>
    </div>
  )
}
