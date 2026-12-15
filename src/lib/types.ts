export type Role = 'teacher' | 'parent'

export interface SessionInfo {
  role: Role
  email: string
  name?: string
}

export interface Teacher {
  id: string
  display_name: string
  school: string | null
  email: string
}

export interface Student {
  id: string
  last_name: string
  first_name: string
  class_name: string | null
  parent_emails: string[]
  parent_phone: string | null
  invited_at?: string | null
}

export type NewStudent = Omit<Student, 'id' | 'invited_at'>

export interface Slot {
  id: string
  starts_at: string
  ends_at: string
  location: string | null
  student_id: string | null
  booked_at: string | null
}

export interface Child {
  student_id: string
  first_name: string
  last_name: string
  class_name: string | null
  teacher_id: string
  teacher_name: string
  school: string | null
}

export type SlotStatus = 'free' | 'mine' | 'taken'

export interface ParentSlot {
  slot_id: string
  starts_at: string
  ends_at: string
  location: string | null
  status: SlotStatus
}

export interface Api {
  demo: boolean
  // Session
  getSession(): Promise<SessionInfo | null>
  onSessionChange(cb: (s: SessionInfo | null) => void): () => void
  teacherSignIn(email: string, password: string): Promise<void>
  teacherSignUp(p: { email: string; password: string; name: string; school: string; code: string }): Promise<{ needsConfirmation: boolean }>
  parentSendCode(email: string): Promise<void>
  parentVerifyCode(email: string, code: string): Promise<void>
  signOut(): Promise<void>
  /** Envoie à l'enseignant un lien par mail pour choisir un nouveau mot de passe. */
  teacherSendResetLink(email: string): Promise<void>
  /** Vrai si la page a été ouverte depuis le lien « mot de passe oublié » reçu par mail. */
  isPasswordRecovery(): boolean
  /** Change le mot de passe de l'utilisateur connecté. */
  changePassword(newPassword: string): Promise<void>
  // Enseignant
  getTeacher(): Promise<Teacher>
  listStudents(): Promise<Student[]>
  importStudents(rows: NewStudent[], replace: boolean): Promise<void>
  updateStudent(s: Student): Promise<void>
  deleteStudent(id: string): Promise<void>
  inviteParents(studentIds: string[]): Promise<number>
  listSlots(fromIso: string, toIso: string): Promise<Slot[]>
  createSlots(slots: { starts_at: string; ends_at: string; location: string | null }[]): Promise<void>
  deleteSlot(id: string): Promise<void>
  releaseSlot(id: string): Promise<void>
  /** Le prof pose lui-même un RDV : sur un créneau existant (slotId) ou sur un nouvel horaire (slot). */
  teacherBook(studentId: string, target: { slotId: string } | { slot: { starts_at: string; ends_at: string; location: string | null } }): Promise<void>
  // Parent
  myChildren(): Promise<Child[]>
  parentSlots(studentId: string): Promise<ParentSlot[]>
  book(slotId: string, studentId: string): Promise<void>
  cancel(slotId: string): Promise<void>
}
