// Mode démonstration : tout est stocké dans le navigateur (localStorage).
// Il sert à essayer l'application sans rien installer.
import type { Api, Child, NewStudent, ParentSlot, SessionInfo, Slot, Student, Teacher } from './types'

const KEY = 'teachmeet-demo-v1'
const TEACHER: Teacher = { id: 'demo-teacher', display_name: 'Mme Martin', school: 'École des Tilleuls', email: 'prof@exemple.fr' }
export const DEMO_PARENT_EMAIL = 'famille.dupont@exemple.fr'

interface DB { session: SessionInfo | null; students: Student[]; slots: Slot[] }

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

function seed(): DB {
  const names: [string, string][] = [
    ['Dupont', 'Léo'], ['Bernard', 'Inès'], ['Petit', 'Gabriel'], ['Robert', 'Jade'], ['Richard', 'Louis'],
    ['Durand', 'Emma'], ['Moreau', 'Raphaël'], ['Laurent', 'Louise'], ['Simon', 'Arthur'], ['Michel', 'Alice'],
    ['Lefebvre', 'Jules'], ['Leroy', 'Chloé'], ['Roux', 'Adam'], ['David', 'Lina'], ['Bertrand', 'Hugo'],
    ['Morel', 'Rose'], ['Fournier', 'Nathan'], ['Girard', 'Mila'], ['Bonnet', 'Tom'], ['Dupont', 'Zoé'],
  ]
  const students: Student[] = names.map(([ln, fn], i) => ({
    id: `s${i}`, last_name: ln, first_name: fn, class_name: i < 10 ? 'CE2 A' : 'CE2 B',
    parent_emails: [ln === 'Dupont' ? DEMO_PARENT_EMAIL : `${fn.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}.${ln.toLowerCase()}@exemple.fr`],
    parent_phone: i % 3 === 0 ? `06 12 34 5${i % 10} ${10 + i}` : null,
  }))
  // Créneaux : mardi et jeudi de la semaine prochaine, 16h30 → 18h30, 20 min
  const now = new Date()
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + 7)
  const slots: Slot[] = []
  for (const dayOffset of [1, 3]) {
    for (let k = 0; k < 6; k++) {
      const s = new Date(monday); s.setDate(monday.getDate() + dayOffset); s.setHours(16, 30 + k * 20, 0, 0)
      const e = new Date(s.getTime() + 20 * 60000)
      slots.push({ id: uid(), starts_at: s.toISOString(), ends_at: e.toISOString(), location: 'Salle de classe', student_id: null, booked_at: null })
    }
  }
  const book = (i: number, st: string) => { slots[i].student_id = st; slots[i].booked_at = new Date().toISOString() }
  book(1, 's1'); book(2, 's4'); book(6, 's7'); book(9, 's12')
  return { session: null, students, slots }
}

// Si le navigateur refuse localStorage, on garde les données en mémoire.
let memory: string | null = null
function load(): DB {
  let raw: string | null = memory
  try { raw = localStorage.getItem(KEY) ?? memory } catch { /* mémoire */ }
  if (raw) return JSON.parse(raw)
  const db = seed(); save(db); return db
}
function save(db: DB) {
  memory = JSON.stringify(db)
  try { localStorage.setItem(KEY, memory) } catch { /* mémoire */ }
}

export function resetDemo() { memory = null; try { localStorage.removeItem(KEY) } catch { /* mémoire */ } }

export function createDemoApi(): Api {
  let db = load()
  const listeners = new Set<(s: SessionInfo | null) => void>()
  const setSession = (s: SessionInfo | null) => { db.session = s; save(db); listeners.forEach((l) => l(s)) }
  const wait = () => new Promise((r) => setTimeout(r, 150))
  const mutate = (fn: (d: DB) => void) => { db = load(); fn(db); save(db) }
  const myKids = () => db.students.filter((s) => db.session && s.parent_emails.includes(db.session.email.toLowerCase()))

  return {
    demo: true,
    async getSession() { db = load(); return db.session },
    onSessionChange(cb) { listeners.add(cb); return () => listeners.delete(cb) },
    async teacherSignIn() { await wait(); setSession({ role: 'teacher', email: TEACHER.email, name: TEACHER.display_name }) },
    async teacherSignUp() { await wait(); setSession({ role: 'teacher', email: TEACHER.email, name: TEACHER.display_name }); return { needsConfirmation: false } },
    async parentSendCode() { await wait() },
    async parentVerifyCode(email) { await wait(); setSession({ role: 'parent', email: email.trim().toLowerCase() }) },
    async signOut() { setSession(null) },
    async teacherSendResetLink() { await wait() },
    isPasswordRecovery() { return false },
    async changePassword() { await wait() },

    async getTeacher() { return TEACHER },
    async listStudents() {
      db = load()
      return [...db.students].sort((a, b) => (a.class_name ?? '').localeCompare(b.class_name ?? '') || a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name))
    },
    async importStudents(rows: NewStudent[], replace) {
      await wait()
      mutate((d) => {
        if (replace) {
          d.slots.forEach((s) => { if (s.student_id) { s.student_id = null; s.booked_at = null } })
          d.students = []
        }
        d.students.push(...rows.map((r) => ({ ...r, id: uid() })))
      })
    },
    async inviteParents(ids) {
      await wait()
      const now = new Date().toISOString()
      let n = 0
      mutate((d) => { d.students.forEach((s) => { if (ids.includes(s.id) && s.parent_emails.length) { s.invited_at = now; n++ } }) })
      return n
    },
    async updateStudent(s) { mutate((d) => { d.students = d.students.map((x) => (x.id === s.id ? s : x)) }) },
    async deleteStudent(id) {
      mutate((d) => {
        d.students = d.students.filter((s) => s.id !== id)
        d.slots.forEach((s) => { if (s.student_id === id) { s.student_id = null; s.booked_at = null } })
      })
    },
    async listSlots(from, to) {
      db = load()
      return db.slots.filter((s) => s.starts_at >= from && s.starts_at < to).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    },
    async createSlots(slots) { await wait(); mutate((d) => { d.slots.push(...slots.map((s) => ({ ...s, id: uid(), student_id: null, booked_at: null }))) }) },
    async deleteSlot(id) { mutate((d) => { d.slots = d.slots.filter((s) => s.id !== id) }) },
    async releaseSlot(id) { mutate((d) => { const s = d.slots.find((x) => x.id === id); if (s) { s.student_id = null; s.booked_at = null } }) },

    async teacherBook(studentId, target) {
      await wait()
      mutate((d) => {
        let s = 'slotId' in target ? d.slots.find((x) => x.id === target.slotId) : undefined
        if (!('slotId' in target)) { s = { ...target.slot, id: uid(), student_id: null, booked_at: null }; d.slots.push(s) }
        if (!s) throw new Error('Créneau introuvable')
        if (s.student_id) throw new Error('Ce créneau est déjà pris.')
        const now = new Date().toISOString()
        d.slots.forEach((x) => { if (x.student_id === studentId && x.starts_at > now) { x.student_id = null; x.booked_at = null } })
        s.student_id = studentId; s.booked_at = now
      })
    },
    async myChildren(): Promise<Child[]> {
      db = load()
      return myKids().map((s) => ({ student_id: s.id, first_name: s.first_name, last_name: s.last_name, class_name: s.class_name, teacher_id: TEACHER.id, teacher_name: TEACHER.display_name, school: TEACHER.school }))
    },
    async parentSlots(studentId): Promise<ParentSlot[]> {
      db = load()
      if (!myKids().some((k) => k.id === studentId)) throw new Error('Accès refusé')
      const now = new Date().toISOString()
      return db.slots
        .filter((s) => s.starts_at > now || s.student_id === studentId)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .map((s) => ({ slot_id: s.id, starts_at: s.starts_at, ends_at: s.ends_at, location: s.location, status: s.student_id == null ? 'free' : s.student_id === studentId ? 'mine' : 'taken' }))
    },
    async book(slotId, studentId) {
      await wait()
      mutate((d) => {
        const s = d.slots.find((x) => x.id === slotId)
        if (!s) throw new Error('Créneau introuvable')
        if (s.student_id) throw new Error("Désolé, ce créneau vient d'être pris")
        const now = new Date().toISOString()
        d.slots.forEach((x) => { if (x.student_id === studentId && x.starts_at > now) { x.student_id = null; x.booked_at = null } })
        s.student_id = studentId; s.booked_at = now
      })
    },
    async cancel(slotId) {
      await wait()
      mutate((d) => { const s = d.slots.find((x) => x.id === slotId); if (s) { s.student_id = null; s.booked_at = null } })
    },
  }
}
