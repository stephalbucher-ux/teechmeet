// Fichiers .ics (agenda iPhone, Android, Outlook…) et lien Google Agenda.
export interface CalEvent { id: string; start: string; end: string; title: string; description?: string; location?: string | null }

const d = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const t = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

export function buildIcs(events: CalEvent[]) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Teachmeet//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@teachmeet`, `DTSTAMP:${d(new Date().toISOString())}`,
      `DTSTART:${d(e.start)}`, `DTEND:${d(e.end)}`, `SUMMARY:${t(e.title)}`)
    if (e.description) lines.push(`DESCRIPTION:${t(e.description)}`)
    if (e.location) lines.push(`LOCATION:${t(e.location)}`)
    lines.push('BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${t(e.title)}`, 'END:VALARM', 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function downloadIcs(events: CalEvent[], filename: string) {
  const blob = new Blob([buildIcs(events)], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export function googleCalendarUrl(e: CalEvent) {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${d(e.start)}/${d(e.end)}`, details: e.description ?? '', location: e.location ?? '' })
  return `https://calendar.google.com/calendar/render?${p}`
}
