import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Child, ParentSlot } from '../lib/types'
import { cap, dayKey, fmtDay, fmtTime } from '../lib/dates'
import { downloadIcs, googleCalendarUrl, type CalEvent } from '../lib/ics'
import { isIosApp } from '../lib/install'

export default function ParentDashboard({ email }: { email: string }) {
  const [children, setChildren] = useState<Child[] | null>(null)
  const [childId, setChildId] = useState('')
  const [slots, setSlots] = useState<ParentSlot[]>([])
  const [pending, setPending] = useState<ParentSlot | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [justBooked, setJustBooked] = useState(false)

  useEffect(() => {
    api.myChildren().then((c) => { setChildren(c); if (c[0]) setChildId(c[0].student_id) }).catch((e) => setError(e.message))
  }, [])
  const loadSlots = useCallback(async () => {
    if (!childId) return
    try { setSlots(await api.parentSlots(childId)) } catch (e) { setError((e as Error).message) }
  }, [childId])
  useEffect(() => { loadSlots() }, [loadSlots])

  const child = children?.find((c) => c.student_id === childId)
  const mine = slots.find((s) => s.status === 'mine' && new Date(s.ends_at) > new Date())
  const future = slots.filter((s) => new Date(s.starts_at) > new Date() && s.status !== 'mine')
  const days = [...new Set(future.map((s) => dayKey(s.starts_at)))]

  const event = (s: ParentSlot): CalEvent => ({
    id: s.slot_id, start: s.starts_at, end: s.ends_at, location: s.location,
    title: `RDV avec ${child?.teacher_name ?? "l'enseignant(e)"} (${child?.first_name ?? ''})`,
    description: `Rendez-vous parents-enseignant pour ${child?.first_name ?? ''} ${child?.last_name ?? ''}${child?.school ? ` – ${child.school}` : ''}`,
  })

  async function book() {
    if (!pending) return
    setBusy(true); setError('')
    try { await api.book(pending.slot_id, childId); setPending(null); setJustBooked(true); await loadSlots() }
    catch (e) { setError((e as Error).message); setPending(null); await loadSlots() } finally { setBusy(false) }
  }
  async function cancel() {
    if (!mine) return
    setBusy(true); setError('')
    try { await api.cancel(mine.slot_id); setConfirmCancel(false); setJustBooked(false); await loadSlots() }
    catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }

  if (children === null) return <div className="loading">Chargement…</div>
  if (children.length === 0) return (
    <div className="card auth">
      <div className="auth-emoji">🔍</div>
      <h1>Aucun enfant trouvé</h1>
      <p>L'adresse <b>{email}</b> ne figure dans aucune liste de classe. Vérifiez que vous utilisez l'adresse donnée à l'école, ou contactez l'enseignant(e) de votre enfant.</p>
      <button className="btn ghost" onClick={() => api.signOut()}>Essayer une autre adresse</button>
    </div>
  )

  return (
    <div className="dash parent-dash">
      <h1>Bonjour ! 👋</h1>
      {children.length > 1 && (
        <div className="tabs kids">
          {children.map((c) => (
            <button key={c.student_id} className={c.student_id === childId ? 'active' : ''} onClick={() => { setChildId(c.student_id); setJustBooked(false) }}>
              🧒 {c.first_name} {c.class_name && <small>{c.class_name}</small>}
            </button>
          ))}
        </div>
      )}
      {child && <p className="lead">Rendez-vous pour <b>{child.first_name} {child.last_name}</b> avec <b>{child.teacher_name}</b>{child.school ? ` · ${child.school}` : ''}</p>}
      {error && <p className="error" onClick={() => setError('')}>{error}</p>}

      {mine && (
        <div className={`card my-rdv ${justBooked ? 'pop' : ''}`}>
          {justBooked && <div className="confetti">🎉</div>}
          <h2>{justBooked ? 'C’est réservé !' : 'Votre rendez-vous'}</h2>
          <p className="rdv-big">📅 {cap(fmtDay(mine.starts_at))}<br />🕒 {fmtTime(mine.starts_at)} – {fmtTime(mine.ends_at)}{mine.location && <><br />📍 {mine.location}</>}</p>
          {!api.demo && <p className="muted">Un mail de confirmation vous est envoyé, et un rappel la veille.</p>}
          <div className="row gap wrap">
            <button className="btn green" onClick={() => downloadIcs([event(mine)], 'rendez-vous-ecole.ics')}>📲 Ajouter à mon agenda</button>
            <a className="btn ghost" href={googleCalendarUrl(event(mine))} target="_blank" rel="noreferrer">Google Agenda</a>
            <button className="btn ghost danger-text" onClick={() => setConfirmCancel(true)}>Annuler le rendez-vous</button>
          </div>
          {isIosApp && <p className="muted">Si l’agenda ne s’ouvre pas, touchez la pièce jointe du mail de confirmation.</p>}
        </div>
      )}

      <div className="card">
        <h2>{mine ? '🔁 Changer de créneau' : '🗓️ Choisissez un créneau'}</h2>
        {days.length === 0 ? <p className="muted">Aucun créneau n'est ouvert pour le moment. Revenez un peu plus tard&nbsp;!</p> : (
          <div className="days">
            {days.map((k) => {
              const list = future.filter((s) => dayKey(s.starts_at) === k)
              const free = list.filter((s) => s.status === 'free').length
              return (
                <div key={k} className="day">
                  <div className="day-title">{cap(fmtDay(list[0].starts_at))} <span className="muted">· {free} libre{free > 1 ? 's' : ''}</span></div>
                  <div className="slot-grid">
                    {list.map((s) => (
                      <button key={s.slot_id} disabled={s.status !== 'free'} className={`slot-btn ${s.status}`} onClick={() => setPending(s)}>
                        {fmtTime(s.starts_at)}
                        <small>{s.status === 'free' ? (s.location ?? 'libre') : 'pris'}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {pending && (
        <div className="modal-bg" onClick={() => setPending(null)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <h2>Réserver ce créneau&nbsp;?</h2>
            <p className="rdv-big">📅 {cap(fmtDay(pending.starts_at))}<br />🕒 {fmtTime(pending.starts_at)} – {fmtTime(pending.ends_at)}{pending.location && <><br />📍 {pending.location}</>}</p>
            {mine && <p className="warn">Votre rendez-vous actuel ({fmtDay(mine.starts_at)} à {fmtTime(mine.starts_at)}) sera annulé et remplacé.</p>}
            <div className="row end gap">
              <button className="btn ghost" onClick={() => setPending(null)}>Retour</button>
              <button className="btn green" disabled={busy} onClick={book}>{busy ? '…' : 'Oui, je réserve'}</button>
            </div>
          </div>
        </div>
      )}
      {confirmCancel && mine && (
        <div className="modal-bg" onClick={() => setConfirmCancel(false)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <h2>Annuler le rendez-vous&nbsp;?</h2>
            <p>Le créneau du {fmtDay(mine.starts_at)} à {fmtTime(mine.starts_at)} sera libéré pour une autre famille. L'enseignant(e) sera prévenu(e).</p>
            <div className="row end gap">
              <button className="btn ghost" onClick={() => setConfirmCancel(false)}>Non, je garde</button>
              <button className="btn danger" disabled={busy} onClick={cancel}>Oui, annuler</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
