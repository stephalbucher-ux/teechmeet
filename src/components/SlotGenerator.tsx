import { useMemo, useState } from 'react'
import { cap, fmtDay, fmtTime, toInputDate } from '../lib/dates'

export interface NewSlot { starts_at: string; ends_at: string; location: string | null }

export default function SlotGenerator({ initialDate, onCreate, onClose }: {
  initialDate: Date
  onCreate: (slots: NewSlot[]) => Promise<void>
  onClose: () => void
}) {
  const [dates, setDates] = useState<string[]>([toInputDate(initialDate)])
  const [from, setFrom] = useState('16:30')
  const [to, setTo] = useState('18:30')
  const [duration, setDuration] = useState(20)
  const [pause, setPause] = useState(0)
  const [location, setLocation] = useState('Salle de classe')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const slots = useMemo(() => {
    const out: NewSlot[] = []
    for (const d of [...new Set(dates)].filter(Boolean).sort()) {
      const [y, m, day] = d.split('-').map(Number)
      const [fh, fm] = from.split(':').map(Number)
      const [th, tm] = to.split(':').map(Number)
      const end = new Date(y, m - 1, day, th, tm)
      let cur = new Date(y, m - 1, day, fh, fm)
      while (out.length < 300) {
        const e = new Date(cur.getTime() + duration * 60000)
        if (e > end) break
        out.push({ starts_at: cur.toISOString(), ends_at: e.toISOString(), location: location.trim() || null })
        cur = new Date(e.getTime() + pause * 60000)
      }
    }
    return out
  }, [dates, from, to, duration, pause, location])

  const past = slots.some((s) => new Date(s.starts_at) < new Date())

  async function go() {
    setBusy(true); setError('')
    try { await onCreate(slots.filter((s) => new Date(s.starts_at) > new Date())); onClose() }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>✨ Ouvrir des créneaux</h2>
        <div className="field">
          <span>Jour(s)</span>
          {dates.map((d, i) => (
            <div key={i} className="row gap">
              <input type="date" value={d} onChange={(e) => setDates(dates.map((x, j) => (j === i ? e.target.value : x)))} />
              {dates.length > 1 && <button className="icon-btn" title="Retirer" onClick={() => setDates(dates.filter((_, j) => j !== i))}>✖</button>}
            </div>
          ))}
          <button className="link" onClick={() => setDates([...dates, dates[dates.length - 1] ?? toInputDate(new Date())])}>+ ajouter un autre jour</button>
        </div>
        <div className="row gap wrap">
          <label className="field">De<input type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="field">À<input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="field">Durée d'un RDV
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[10, 15, 20, 25, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
          <label className="field">Pause entre deux
            <select value={pause} onChange={(e) => setPause(Number(e.target.value))}>
              {[0, 5, 10, 15].map((m) => <option key={m} value={m}>{m ? `${m} min` : 'aucune'}</option>)}
            </select>
          </label>
        </div>
        <label className="field">Lieu
          <input list="locations" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Salle de classe, visio, téléphone…" />
          <datalist id="locations"><option>Salle de classe</option><option>Par téléphone</option><option>En visio</option><option>Bureau de la direction</option></datalist>
        </label>
        <div className="preview">
          {slots.length === 0 ? <p className="muted">Aucun créneau : vérifiez les horaires.</p> : (
            <>
              <b>{slots.length} créneau{slots.length > 1 ? 'x' : ''} :</b>
              {[...new Set(slots.map((s) => s.starts_at.slice(0, 10) + fmtDay(s.starts_at)))].map((k) => {
                const day = k.slice(10)
                const list = slots.filter((s) => fmtDay(s.starts_at) === day)
                return <div key={k} className="preview-day"><span>{cap(day)}</span> {list.map((s) => <span key={s.starts_at} className="chip">{fmtTime(s.starts_at)}</span>)}</div>
              })}
            </>
          )}
          {past && <p className="warn">Les créneaux déjà passés ne seront pas créés.</p>}
        </div>
        {error && <p className="error">{error}</p>}
        <div className="row end gap">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn green" disabled={busy || !slots.length} onClick={go}>{busy ? 'Création…' : 'Ouvrir ces créneaux'}</button>
        </div>
      </div>
    </div>
  )
}
