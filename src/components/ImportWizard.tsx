import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import type { NewStudent } from '../lib/types'

type FieldKey = 'last_name' | 'first_name' | 'parent_email' | 'parent_email2' | 'class_name' | 'parent_phone'
const FIELDS: { key: FieldKey; label: string; required: boolean; emoji: string; guess: RegExp }[] = [
  { key: 'last_name', label: "Nom de l'élève", required: true, emoji: '🔤', guess: /^nom(?!.*pr[eé]nom)|nom.*[eé]l[eè]ve|^last|famille/i },
  { key: 'first_name', label: "Prénom de l'élève", required: true, emoji: '🙂', guess: /pr[eé]nom|first/i },
  { key: 'parent_email', label: 'Mail des parents', required: true, emoji: '✉️', guess: /mail|courriel/i },
  { key: 'parent_email2', label: '2e mail (facultatif)', required: false, emoji: '✉️', guess: /mail.*(2|resp.*2|p[eè]re|m[eè]re)/i },
  { key: 'class_name', label: 'Classe', required: false, emoji: '🏫', guess: /classe|niveau|division|class/i },
  { key: 'parent_phone', label: 'Téléphone des parents (facultatif)', required: false, emoji: '📞', guess: /t[eé]l|phone|portable|mobile/i },
]
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function splitEmails(v: string) {
  return v.split(/[;,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean)
}

export default function ImportWizard({ onImport, onCancel, hasStudents }: {
  onImport: (rows: NewStudent[], replace: boolean) => Promise<void>
  onCancel: () => void
  hasStudents: boolean
}) {
  const [fileName, setFileName] = useState('')
  const [book, setBook] = useState<XLSX.WorkBook | null>(null)
  const [sheet, setSheet] = useState('')
  const [hasHeader, setHasHeader] = useState(true)
  const [map, setMap] = useState<Record<FieldKey, number>>({ last_name: -1, first_name: -1, parent_email: -1, parent_email2: -1, class_name: -1, parent_phone: -1 })
  const [fixedClass, setFixedClass] = useState('')
  const [replace, setReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const grid: string[][] = useMemo(() => {
    if (!book || !sheet) return []
    const raw = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[sheet], { header: 1, raw: false, defval: '' })
    return raw.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c !== ''))
  }, [book, sheet])

  const width = Math.max(0, ...grid.slice(0, 50).map((r) => r.length))
  const headers = Array.from({ length: width }, (_, i) => (hasHeader && grid[0]?.[i]) || `Colonne ${XLSX.utils.encode_col(i)}`)
  const body = hasHeader ? grid.slice(1) : grid

  function autoMap(g: string[][]) {
    const h = g[0] ?? []
    const used = new Set<number>()
    const m = { ...map }
    // Ordre : on devine d'abord les champs les plus spécifiques
    for (const key of ['first_name', 'parent_email2', 'parent_email', 'class_name', 'parent_phone', 'last_name'] as FieldKey[]) {
      const f = FIELDS.find((x) => x.key === key)!
      const idx = h.findIndex((c, i) => !used.has(i) && f.guess.test(c))
      m[key] = idx
      if (idx >= 0) used.add(idx)
    }
    if (m.parent_email2 >= 0 && m.parent_email < 0) { m.parent_email = m.parent_email2; m.parent_email2 = -1 }
    setMap(m)
  }

  async function onFile(f: File) {
    setError('')
    try {
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' })
      setBook(wb); setFileName(f.name)
      const first = wb.SheetNames[0]; setSheet(first)
      const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[first], { header: 1, raw: false, defval: '' })
      autoMap(raw.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c)))
    } catch {
      setError("Impossible de lire ce fichier. Formats acceptés : Excel (.xlsx, .xls), LibreOffice (.ods) ou CSV.")
    }
  }

  const rows = useMemo(() => body.map((r) => {
    const get = (k: FieldKey) => (map[k] >= 0 ? r[map[k]] ?? '' : '')
    const emails = [...new Set([...splitEmails(get('parent_email')), ...splitEmails(get('parent_email2'))])]
    const s: NewStudent = {
      last_name: get('last_name'), first_name: get('first_name'),
      class_name: (map.class_name >= 0 ? get('class_name') : fixedClass.trim()) || null,
      parent_emails: emails, parent_phone: get('parent_phone') || null,
    }
    const problems: string[] = []
    if (!s.last_name) problems.push('nom manquant')
    if (!s.first_name) problems.push('prénom manquant')
    if (!emails.length) problems.push('mail manquant')
    else if (emails.some((e) => !EMAIL.test(e))) problems.push('mail invalide')
    return { s, problems }
  }), [body, map, fixedClass])

  const ready = map.last_name >= 0 && map.first_name >= 0 && map.parent_email >= 0
  const valid = rows.filter((r) => !r.problems.length)
  const invalid = rows.length - valid.length

  async function go() {
    setBusy(true); setError('')
    try {
      await onImport(valid.map((r) => r.s), replace)
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="card import">
      <h2>📥 Importer ma liste d'élèves</h2>
      {!book ? (
        <>
          <p>Choisissez votre fichier Excel. Il doit contenir au moins le <b>nom</b>, le <b>prénom</b> et le <b>mail des parents</b>. Le fichier est lu sur votre ordinateur&nbsp;: seules les colonnes choisies sont enregistrées.</p>
          <label className="dropzone">
            <input type="file" accept=".xlsx,.xls,.ods,.csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            <span className="big">📄</span>
            <b>Cliquez pour choisir un fichier</b>
            <small>.xlsx, .xls, .ods ou .csv</small>
          </label>
          <a className="link" href="modele-eleves.xlsx" download>Télécharger un fichier modèle</a>
          {error && <p className="error">{error}</p>}
          <div className="row end"><button className="btn ghost" onClick={onCancel}>Annuler</button></div>
        </>
      ) : (
        <>
          <p className="muted">Fichier : <b>{fileName}</b> · <button className="link" onClick={() => setBook(null)}>changer</button></p>
          <div className="row wrap gap">
            {book.SheetNames.length > 1 && (
              <label className="field">Onglet
                <select value={sheet} onChange={(e) => setSheet(e.target.value)}>{book.SheetNames.map((n) => <option key={n}>{n}</option>)}</select>
              </label>
            )}
            <label className="check"><input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} /> La première ligne contient les titres des colonnes</label>
          </div>

          <h3>1. Dans quelle colonne se trouve chaque information&nbsp;?</h3>
          <div className="mapping">
            {FIELDS.map((f) => (
              <label key={f.key} className={`map-item ${f.required && map[f.key] < 0 ? 'missing' : ''}`}>
                <span>{f.emoji} {f.label}{f.required && <em> *</em>}</span>
                <select value={map[f.key]} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })}>
                  <option value={-1}>{f.required ? '— choisir —' : '— aucune —'}</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
                {f.key === 'class_name' && map.class_name < 0 && (
                  <input placeholder="ou une seule classe, ex. CE1" value={fixedClass} onChange={(e) => setFixedClass(e.target.value)} />
                )}
              </label>
            ))}
          </div>

          {ready && (
            <>
              <h3>2. Vérifiez l'aperçu</h3>
              <p>
                <span className="pill green">✅ {valid.length} élève{valid.length > 1 ? 's' : ''} prêt{valid.length > 1 ? 's' : ''}</span>{' '}
                {invalid > 0 && <span className="pill red">⚠️ {invalid} ligne{invalid > 1 ? 's' : ''} ignorée{invalid > 1 ? 's' : ''}</span>}
              </p>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Nom</th><th>Prénom</th><th>Classe</th><th>Mail(s) parents</th><th>Téléphone</th><th></th></tr></thead>
                  <tbody>
                    {rows.slice(0, 8).map((r, i) => (
                      <tr key={i} className={r.problems.length ? 'bad' : ''}>
                        <td>{r.s.last_name}</td><td>{r.s.first_name}</td><td>{r.s.class_name}</td>
                        <td>{r.s.parent_emails.join(', ')}</td><td>{r.s.parent_phone}</td>
                        <td>{r.problems.join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 8 && <p className="muted">… et {rows.length - 8} autres lignes.</p>}
              {invalid > 0 && (
                <details><summary>Voir les lignes ignorées</summary>
                  <ul>{rows.filter((r) => r.problems.length).map((r, i) => <li key={i}>{r.s.first_name} {r.s.last_name} : {r.problems.join(', ')}</li>)}</ul>
                </details>
              )}
              <h3>3. Enregistrer</h3>
              {hasStudents && (
                <div className="row wrap gap">
                  <label className="check"><input type="radio" checked={!replace} onChange={() => setReplace(false)} /> Ajouter à ma liste actuelle</label>
                  <label className="check"><input type="radio" checked={replace} onChange={() => setReplace(true)} /> Remplacer ma liste (les rendez-vous de l'ancienne liste seront annulés)</label>
                </div>
              )}
            </>
          )}
          {error && <p className="error">{error}</p>}
          <div className="row end gap">
            <button className="btn ghost" onClick={onCancel}>Annuler</button>
            <button className="btn green" disabled={!ready || !valid.length || busy} onClick={go}>
              {busy ? 'Import en cours…' : `Importer ${valid.length} élève${valid.length > 1 ? 's' : ''}`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
