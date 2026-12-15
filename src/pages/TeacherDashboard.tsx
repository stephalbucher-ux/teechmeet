import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import type { Slot, Student, Teacher } from '../lib/types'
import { addDays, cap, fmtDay, fmtTime, startOfWeek } from '../lib/dates'
import { downloadIcs } from '../lib/ics'
import WeekCalendar from '../components/WeekCalendar'
import SlotGenerator, { type NewSlot } from '../components/SlotGenerator'
import ImportWizard from '../components/ImportWizard'
import ManualBooking from '../components/ManualBooking'
import PasswordForm from '../components/PasswordForm'

type Tab = 'calendar' | 'students' | 'settings'

export default function TeacherDashboard() {
  const [teacher, setTeacher] = useState<Teacher | null>(null)
  const [students, setStudents] = useState<Student[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [tab, setTab] = useState<Tab>('calendar')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [generatorDate, setGeneratorDate] = useState<Date | null>(null)
  const [selected, setSelected] = useState<Slot | null>(null)
  const [importing, setImporting] = useState(false)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<{ msg: string; ok: string; run: () => void } | null>(null)
  const [inviting, setInviting] = useState(false)
  const [manual, setManual] = useState<{ studentId?: string; slotId?: string } | null>(null)
  const jumped = useRef(false)
  const [inviteWho, setInviteWho] = useState<'new' | 'norvd' | 'all'>('new')
  const [inviteBusy, setInviteBusy] = useState(false)

  const reload = useCallback(async () => {
    try {
      const from = addDays(new Date(), -120).toISOString()
      const to = addDays(new Date(), 400).toISOString()
      const [t, st, sl] = await Promise.all([api.getTeacher(), api.listStudents(), api.listSlots(from, to)])
      setTeacher(t); setStudents(st); setSlots(sl)
      // À l'ouverture : si la semaine en cours est vide, on affiche directement la semaine des prochains créneaux
      if (!jumped.current) {
        jumped.current = true
        const ws = startOfWeek(new Date()), we = addDays(ws, 7)
        const nowIso = new Date().toISOString()
        const thisWeek = sl.some((x) => { const d = new Date(x.starts_at); return d >= ws && d < we })
        const next = sl.find((x) => x.starts_at > nowIso)
        if (!thisWeek && next) setWeekStart(startOfWeek(new Date(next.starts_at)))
      }
    } catch (e) { setError((e as Error).message) }
  }, [])
  useEffect(() => { reload() }, [reload])

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3500) }
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students])
  const now = new Date().toISOString()
  const upcoming = slots.filter((s) => s.ends_at > now)
  const booked = upcoming.filter((s) => s.student_id)
  const bookedIds = new Set(booked.map((s) => s.student_id))
  const withoutRdv = students.filter((s) => !bookedIds.has(s.id))
  const neverInvited = students.filter((s) => !s.invited_at && s.parent_emails.length)
  const inviteGroups = { new: neverInvited, norvd: withoutRdv, all: students }
  const freeUpcoming = upcoming.filter((s) => !s.student_id).length

  async function sendInvites() {
    const list = inviteGroups[inviteWho]
    setInviteBusy(true)
    try {
      const n = await api.inviteParents(list.map((s) => s.id))
      setInviting(false)
      flash(api.demo ? `✉️ ${n} invitation${n > 1 ? 's' : ''} (simulée${n > 1 ? 's' : ''} en démo)` : `✉️ ${n} invitation${n > 1 ? 's' : ''} en cours d'envoi`)
      await reload()
    } catch (e) { setError((e as Error).message) } finally { setInviteBusy(false) }
  }

  const nextSlot = upcoming.find((s) => !s.student_id && s.starts_at > now) ?? upcoming.find((s) => s.starts_at > now)
  const goNext = () => { if (nextSlot) setWeekStart(startOfWeek(new Date(nextSlot.starts_at))) }

  const weekSlots = slots.filter((s) => { const d = new Date(s.starts_at); return d >= weekStart && d < addDays(weekStart, 7) })

  function exportIcs() {
    downloadIcs(booked.map((s) => {
      const k = byId.get(s.student_id!)
      return { id: s.id, start: s.starts_at, end: s.ends_at, location: s.location,
        title: `RDV parents ${k ? `${k.first_name} ${k.last_name}` : ''}`.trim(),
        description: k ? `Classe : ${k.class_name ?? ''}\nMail : ${k.parent_emails.join(', ')}${k.parent_phone ? `\nTél : ${k.parent_phone}` : ''}` : '' }
    }), 'mes-rendez-vous-parents.ics')
  }

  async function act(fn: () => Promise<void>, msg: string) {
    try { await fn(); setSelected(null); flash(msg); await reload() } catch (e) { setError((e as Error).message) }
  }

  const kid = selected?.student_id ? byId.get(selected.student_id) : null

  return (
    <div className="dash">
      <div className="dash-head">
        <div>
          <h1>Bonjour {teacher?.display_name ?? ''} 👋</h1>
          {teacher?.school && <p className="muted">{teacher.school}</p>}
        </div>
        <div className="stats">
          <div className="stat yellow"><b>{upcoming.length}</b><span>créneaux ouverts</span></div>
          <div className="stat green"><b>{booked.length}</b><span>rendez-vous pris</span></div>
          <div className="stat coral"><b>{withoutRdv.length}</b><span>familles sans RDV</span></div>
        </div>
      </div>

      <div className="tabs big">
        <button className={tab === 'calendar' ? 'active' : ''} onClick={() => setTab('calendar')}>📅 Mon calendrier</button>
        <button className={tab === 'students' ? 'active' : ''} onClick={() => setTab('students')}>🧒 Mes élèves ({students.length})</button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>⚙️ Paramètres</button>
      </div>
      {error && <p className="error" onClick={() => setError('')}>{error}</p>}

      {tab === 'calendar' && (
        <div className="card">
          {students.length === 0 && (
            <div className="hint">👉 Commencez par <button className="link" onClick={() => { setTab('students'); setImporting(true) }}>importer votre liste d'élèves</button> : les parents ne pourront se connecter qu'ensuite.</div>
          )}
          {students.length > 0 && neverInvited.length > 0 && freeUpcoming > 0 && (
            <div className="hint">✉️ {neverInvited.length} famille{neverInvited.length > 1 ? 's n’ont' : ' n’a'} pas encore reçu d'invitation. <button className="link" onClick={() => { setInviteWho('new'); setInviting(true) }}>Inviter les parents</button></div>
          )}
          <div className="cal-toolbar">
            <div className="row gap">
              <button className="btn small ghost" onClick={() => setWeekStart(addDays(weekStart, -7))}>◀</button>
              <button className="btn small ghost" onClick={() => setWeekStart(startOfWeek(new Date()))}>Aujourd'hui</button>
              <button className="btn small ghost" onClick={() => setWeekStart(addDays(weekStart, 7))}>▶</button>
              <button className="btn small blue" disabled={!nextSlot} onClick={goNext} title={nextSlot ? `Prochain créneau : ${fmtDay(nextSlot.starts_at)} à ${fmtTime(nextSlot.starts_at)}` : 'Aucun créneau à venir'}>⏭ Prochains créneaux</button>
              <b className="week-label">Semaine du {fmtDay(weekStart)}</b>
            </div>
            <div className="row gap wrap">
              <button className="btn small ghost" disabled={!booked.length} onClick={exportIcs} title="Fichier à ouvrir sur votre téléphone ou ordinateur">📲 Mes RDV dans mon agenda</button>
              <button className="btn small coral" disabled={!students.length} onClick={() => setManual({})}>📌 Poser un RDV</button>
              <button className="btn green" onClick={() => setGeneratorDate(addDays(weekStart, new Date() > weekStart ? Math.min(5, (new Date().getDay() + 6) % 7) : 0))}>+ Ouvrir des créneaux</button>
            </div>
          </div>
          <div className="legend"><span className="lg free" /> Libre <span className="lg booked" /> Réservé <span className="muted">· Cliquez sur « + » à côté d'un jour pour y ouvrir des créneaux</span></div>
          <div className="cal-scroll">
            <WeekCalendar weekStart={weekStart} slots={weekSlots} students={byId} onSlotClick={setSelected} onAddDay={setGeneratorDate} />
          </div>

          <h3>📋 Prochains rendez-vous</h3>
          {booked.length === 0 ? <p className="muted">Aucun rendez-vous pour l'instant.</p> : (
            <ul className="rdv-list">
              {booked.map((s) => { const k = byId.get(s.student_id!); return (
                <li key={s.id} onClick={() => setSelected(s)}>
                  <span className="rdv-date">{cap(fmtDay(s.starts_at))} · {fmtTime(s.starts_at)}</span>
                  <span>{k ? `${k.first_name} ${k.last_name}` : 'Élève supprimé'}</span>
                  {k?.class_name && <span className="pill">{k.class_name}</span>}
                </li>) })}
            </ul>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="card narrow">
          <h2>🔑 Changer mon mot de passe</h2>
          {teacher && <p>Compte : <b>{teacher.email}</b></p>}
          <PasswordForm />
        </div>
      )}

      {tab === 'students' && (importing ? (
        <ImportWizard hasStudents={students.length > 0} onCancel={() => setImporting(false)}
          onImport={async (rows, replace) => { await api.importStudents(rows, replace); setImporting(false); flash(`🎉 ${rows.length} élèves importés. Pensez à inviter les parents !`); await reload() }} />
      ) : (
        <div className="card">
          <div className="row between wrap gap">
            <h2>🧒 Mes élèves</h2>
            <div className="row gap wrap">
              {students.length > 0 && (
                <button className="btn coral" onClick={() => { setInviteWho(neverInvited.length ? 'new' : 'norvd'); setInviting(true) }}>✉️ Inviter les parents</button>
              )}
              <button className="btn blue" onClick={() => setImporting(true)}>📥 Importer un fichier Excel</button>
            </div>
          </div>
          {students.length === 0 ? <p className="muted">Aucun élève. Importez votre liste pour commencer.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Élève</th><th>Classe</th><th>Mail(s) des parents</th><th>Téléphone</th><th>Invitation</th><th>Rendez-vous</th><th></th></tr></thead>
                <tbody>
                  {students.map((s) => { const r = booked.find((b) => b.student_id === s.id); return (
                    <tr key={s.id}>
                      <td><b>{s.last_name}</b> {s.first_name}</td><td>{s.class_name}</td>
                      <td>{s.parent_emails.join(', ')}</td><td>{s.parent_phone}</td>
                      <td>{s.invited_at ? <span className="pill blue" title={new Date(s.invited_at).toLocaleString('fr-FR')}>envoyée le {new Date(s.invited_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span> : <span className="pill">non</span>}</td>
                      <td>{r ? <span className="pill green">{cap(fmtDay(r.starts_at))} {fmtTime(r.starts_at)}</span> : <span className="pill">pas encore</span>}</td>
                      <td className="nowrap"><button className="icon-btn" title="Poser un rendez-vous pour cet élève" onClick={() => setManual({ studentId: s.id })}>📌</button><button className="icon-btn" title="Retirer cet élève" onClick={() => setAsk({ msg: `Retirer ${s.first_name} ${s.last_name} de la liste ?${r ? ' Son rendez-vous sera annulé.' : ''}`, ok: 'Retirer', run: () => act(() => api.deleteStudent(s.id), 'Élève retiré') })}>🗑️</button></td>
                    </tr>) })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}

      {generatorDate && (
        <SlotGenerator initialDate={generatorDate} onClose={() => setGeneratorDate(null)}
          onCreate={async (list: NewSlot[]) => { await api.createSlots(list); flash(`✨ ${list.length} créneaux ouverts`); setWeekStart(startOfWeek(new Date(list[0]?.starts_at ?? weekStart))); await reload() }} />
      )}

      {selected && (
        <div className="modal-bg" onClick={() => setSelected(null)}>
          <div className="modal small" onClick={(e) => e.stopPropagation()}>
            <h2>{selected.student_id ? '📌 Rendez-vous' : '🟢 Créneau libre'}</h2>
            <p><b>{cap(fmtDay(selected.starts_at))}</b><br />de {fmtTime(selected.starts_at)} à {fmtTime(selected.ends_at)}{selected.location && <><br />📍 {selected.location}</>}</p>
            {selected.student_id && (kid ? (
              <div className="kid-card">
                <b>{kid.first_name} {kid.last_name}</b> {kid.class_name && <span className="pill">{kid.class_name}</span>}
                <div>✉️ {kid.parent_emails.map((m) => <a key={m} href={`mailto:${m}`}>{m} </a>)}</div>
                {kid.parent_phone && <div>📞 <a href={`tel:${kid.parent_phone.replace(/\s/g, '')}`}>{kid.parent_phone}</a></div>}
              </div>
            ) : <p className="muted">Élève retiré de la liste.</p>)}
            <div className="row end gap wrap">
              {!selected.student_id && selected.starts_at > now && students.length > 0 && (
                <button className="btn coral" onClick={() => { setManual({ slotId: selected.id }); setSelected(null) }}>📌 Réserver pour un élève</button>
              )}
              {selected.student_id && selected.starts_at > now && (
                <button className="btn ghost" onClick={() => setAsk({ msg: 'Annuler ce rendez-vous ? La famille sera prévenue par mail et le créneau redeviendra libre.', ok: 'Annuler le RDV', run: () => act(() => api.releaseSlot(selected.id), 'Rendez-vous annulé, la famille est prévenue') })}>Annuler le RDV</button>
              )}
              <button className="btn danger" onClick={() => setAsk({ msg: selected.student_id ? 'Supprimer ce créneau ? La famille sera prévenue par mail.' : 'Supprimer ce créneau ?', ok: 'Supprimer', run: () => act(() => api.deleteSlot(selected.id), 'Créneau supprimé') })}>Supprimer le créneau</button>
              <button className="btn" onClick={() => setSelected(null)}>Fermer</button>
            </div>
          </div>
        </div>
      )}
      {manual && (
        <ManualBooking students={students} slots={slots} initialStudentId={manual.studentId} initialSlotId={manual.slotId}
          onClose={() => setManual(null)}
          onBook={async (studentId, target) => {
            await api.teacherBook(studentId, target)
            const k = byId.get(studentId)
            flash(`📌 Rendez-vous posé pour ${k?.first_name ?? 'l’élève'}${api.demo ? '' : ', la famille est prévenue par mail'}`)
            const when = 'slotId' in target ? slots.find((x) => x.id === target.slotId)?.starts_at : target.slot.starts_at
            if (when) setWeekStart(startOfWeek(new Date(when)))
            setTab('calendar')
            await reload()
          }} />
      )}
      {inviting && (
        <div className="modal-bg" onClick={() => setInviting(false)}>
          <div className="modal small invite" onClick={(e) => e.stopPropagation()}>
            <h2>✉️ Inviter les parents</h2>
            <p>Chaque famille reçoit un mail avec le lien du site et la marche à suivre pour réserver. Si elle répond au mail, la réponse arrive dans votre boîte ({teacher?.email}).</p>
            {freeUpcoming === 0 && <p className="warn">Vous n'avez aucun créneau libre à venir : ouvrez d'abord des créneaux, sinon les parents ne pourront rien réserver.</p>}
            <div className="choices">
              {([['new', 'Les familles jamais invitées'], ['norvd', 'Les familles sans rendez-vous (relance)'], ['all', 'Toutes les familles']] as const).map(([k, label]) => (
                <label key={k} className={`choice ${inviteWho === k ? 'on' : ''}`}>
                  <input type="radio" checked={inviteWho === k} onChange={() => setInviteWho(k)} />
                  <span>{label}</span><b>{inviteGroups[k].length}</b>
                </label>
              ))}
            </div>
            <div className="row end gap">
              <button className="btn ghost" onClick={() => setInviting(false)}>Annuler</button>
              <button className="btn coral" disabled={inviteBusy || inviteGroups[inviteWho].length === 0} onClick={sendInvites}>
                {inviteBusy ? 'Envoi…' : `Envoyer ${inviteGroups[inviteWho].length} invitation${inviteGroups[inviteWho].length > 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
      {ask && (
        <div className="modal-bg top" onClick={() => setAsk(null)}>
          <div className="modal small warn-top" onClick={(e) => e.stopPropagation()}>
            <h2>Vous êtes sûr(e)&nbsp;?</h2>
            <p>{ask.msg}</p>
            <div className="row end gap">
              <button className="btn ghost" onClick={() => setAsk(null)}>Retour</button>
              <button className="btn danger" onClick={() => { ask.run(); setAsk(null) }}>{ask.ok}</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
