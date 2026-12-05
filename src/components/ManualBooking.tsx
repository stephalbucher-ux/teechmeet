import { useMemo, useState } from 'react'
import type { Slot, Student } from '../lib/types'
import { cap, fmtDay, fmtTime, toInputDate } from '../lib/dates'

export default function ManualBooking({ students, slots, initialStudentId, initialSlotId, onBook, onClose }: {
  students: Student[]
  slots: Slot[]
  initialStudentId?: string
  initialSlotId?: string
  onBook: (studentId: string, target: { slotId: string } | { slot: { starts_at: string; ends_at: string; location: string | null } }) => Promise<void>
  onClose: () => void
}) {
  const now = new Date().toISOString()
  const free = slots.filter((s) => !s.student_id && s.starts_at > now)
  const current = useMemo(() => new Map(slots.filter((s) => s.student_id && s.starts_at > now).map((s) => [s.student_id!, s])), [slots, now])
  const [studentId, setStudentId] = useState(initialStudentId ?? '')
  const [mode, setMode] = useState<'slot' | 'custom'>(free.length || initialSlotId ? 'slot' : 'custom')
  const [slotId, setSlotId] = useState(initialSlotId ?? free[0]?.id ?? '')
  const [date, setDate] = useState(toInputDate(new Date(Date.now() + 86400000)))
  const [time, setTime] = useState('16:30')
  const [duration, setDuration] = useState(20)
  const [location, setLocation] = useState('Salle de classe')
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const shown = students.filter((s) => `${s.first_name} ${s.last_name} ${s.class_name ?? ''}`.toLowerCase().includes(filter.toLowerCase()))
  const old = studentId ? current.get(studentId) : undefined
  const kid = students.find((s) => s.id === studentId)

  async function go() {
    setError('')
    if (!studentId) return setError('Choisissez un élève.')
    let target: Parameters<typeof onBook>[1]
    if (mode === 'slot') {
      if (!slotId) return setError('Choisissez un créneau.')
      target = { slotId }
    } else {
      const [y, m, d] = date.split('-').map(Number)
      const [h, mi] = time.split(':').map(Number)
      const start = new Date(y, m - 1, d, h, mi)
      if (isNaN(start.getTime()) || start < new Date()) return setError('Choisissez une date et une heure à venir.')
      target = { slot: { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + duration * 60000).toISOString(), location: location.trim() || null } }
    }
    setBusy(true)
    try { await onBook(studentId, target); onClose() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal manual" onClick={(e) => e.stopPropagation()}>
        <h2>📌 Poser un rendez-vous</h2>
        <p className="muted">Pour une famille qui vous a contacté(e) directement. Elle reçoit le mail de confirmation et le rappel de la veille, comme si elle avait réservé elle-même.</p>

        <div className="field">
          <span>Élève</span>
          {!initialStudentId && <input placeholder="🔍 Rechercher un élève…" value={filter} onChange={(e) => setFilter(e.target.value)} />}
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} size={initialStudentId ? undefined : Math.min(6, Math.max(2, shown.length))}>
            {initialStudentId ? null : <option value="" disabled>— choisir —</option>}
            {(initialStudentId ? students.filter((s) => s.id === initialStudentId) : shown).map((s) => (
              <option key={s.id} value={s.id}>
                {s.last_name} {s.first_name}{s.class_name ? ` · ${s.class_name}` : ''}{current.has(s.id) ? ' · a déjà un RDV' : ''}
              </option>
            ))}
          </select>
          {kid && !kid.parent_emails.length && <span className="warn">Aucun mail parent pour cet élève : la famille ne sera pas prévenue.</span>}
          {old && <span className="warn">{kid?.first_name} a déjà un RDV le {fmtDay(old.starts_at)} à {fmtTime(old.starts_at)} : il sera remplacé et ce créneau libéré.</span>}
        </div>

        <div className="choices two">
          <label className={`choice ${mode === 'slot' ? 'on' : ''}`}>
            <input type="radio" checked={mode === 'slot'} onChange={() => setMode('slot')} disabled={!free.length} />
            <span>Un de mes créneaux libres</span><b>{free.length}</b>
          </label>
          <label className={`choice ${mode === 'custom' ? 'on' : ''}`}>
            <input type="radio" checked={mode === 'custom'} onChange={() => setMode('custom')} />
            <span>Un autre horaire</span>
          </label>
        </div>

        {mode === 'slot' ? (
          <label className="field">Créneau
            <select value={slotId} onChange={(e) => setSlotId(e.target.value)}>
              {free.map((s) => <option key={s.id} value={s.id}>{cap(fmtDay(s.starts_at))} · {fmtTime(s.starts_at)}–{fmtTime(s.ends_at)}{s.location ? ` · ${s.location}` : ''}</option>)}
            </select>
          </label>
        ) : (
          <>
            <div className="row gap wrap">
              <label className="field">Jour<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <label className="field">Heure<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
              <label className="field">Durée
                <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                  {[10, 15, 20, 25, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
                </select>
              </label>
            </div>
            <label className="field">Lieu<input list="locations-manual" value={location} onChange={(e) => setLocation(e.target.value)} />
              <datalist id="locations-manual"><option>Salle de classe</option><option>Par téléphone</option><option>En visio</option></datalist>
            </label>
          </>
        )}

        {error && <p className="error">{error}</p>}
        <div className="row end gap">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn coral" disabled={busy} onClick={go}>{busy ? '…' : 'Confirmer le rendez-vous'}</button>
        </div>
      </div>
    </div>
  )
}
