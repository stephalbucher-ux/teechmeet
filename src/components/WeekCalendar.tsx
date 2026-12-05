import type { Slot, Student } from '../lib/types'
import { addDays, cap, fmtShortDay, fmtTime, sameDay } from '../lib/dates'

const HOUR_PX = 56

export default function WeekCalendar({ weekStart, slots, students, onSlotClick, onAddDay }: {
  weekStart: Date
  slots: Slot[]
  students: Map<string, Student>
  onSlotClick: (s: Slot) => void
  onAddDay: (d: Date) => void
}) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const shown = days.filter((d, i) => i < 6 || slots.some((s) => sameDay(new Date(s.starts_at), d)))
  const hours = slots.flatMap((s) => [new Date(s.starts_at).getHours(), new Date(s.ends_at).getHours() + (new Date(s.ends_at).getMinutes() ? 1 : 0)])
  const minH = hours.length ? Math.max(0, Math.min(...hours) - 1) : 8
  const maxH = hours.length ? Math.min(24, Math.max(minH + 4, Math.max(...hours) + 1)) : 18
  const today = new Date()

  return (
    <div className="cal" style={{ gridTemplateColumns: `52px repeat(${shown.length}, minmax(110px, 1fr))` }}>
      <div className="cal-corner" />
      {shown.map((d) => (
        <div key={d.toISOString()} className={`cal-head ${sameDay(d, today) ? 'today' : ''}`}>
          <span>{cap(fmtShortDay(d))}</span>
          <button className="add-day" title="Ouvrir des créneaux ce jour-là" onClick={() => onAddDay(d)}>+</button>
        </div>
      ))}
      <div className="cal-hours" style={{ height: (maxH - minH) * HOUR_PX }}>
        {Array.from({ length: maxH - minH }, (_, i) => <div key={i} style={{ top: i * HOUR_PX }}>{minH + i}h</div>)}
      </div>
      {shown.map((d) => (
        <div key={d.toISOString()} className={`cal-day ${d < new Date(today.getFullYear(), today.getMonth(), today.getDate()) ? 'past' : ''}`}
          style={{ height: (maxH - minH) * HOUR_PX, backgroundSize: `100% ${HOUR_PX}px` }}
          onDoubleClick={() => onAddDay(d)}>
          {slots.filter((s) => sameDay(new Date(s.starts_at), d)).map((s) => {
            const st = new Date(s.starts_at), en = new Date(s.ends_at)
            const top = (st.getHours() + st.getMinutes() / 60 - minH) * HOUR_PX
            const h = Math.max(22, ((en.getTime() - st.getTime()) / 3600000) * HOUR_PX - 3)
            const kid = s.student_id ? students.get(s.student_id) : null
            return (
              <button key={s.id} className={`slot ${s.student_id ? 'booked' : 'free'}`} style={{ top, height: h }}
                onClick={(e) => { e.stopPropagation(); onSlotClick(s) }} title={kid ? `${kid.first_name} ${kid.last_name}` : 'Libre'}>
                <span className="slot-time">{fmtTime(s.starts_at)}</span>
                <span className="slot-label">{s.student_id ? (kid ? `${kid.first_name} ${kid.last_name.charAt(0)}.` : 'Réservé') : 'Libre'}</span>
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
