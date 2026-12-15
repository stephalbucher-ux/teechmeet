import { createClient, type Session } from '@supabase/supabase-js'
import type { Api, SessionInfo, Teacher } from './types'

export function createSupabaseApi(url: string, anonKey: string): Api {
  // Lien « mot de passe oublié » : Supabase renvoie vers l'appli avec #access_token=…&type=recovery.
  // On le repère avant que le client ne nettoie l'adresse.
  let recovery = typeof location !== 'undefined' && /type=recovery/.test(location.hash)
  const sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })

  async function toInfo(s: Session | null): Promise<SessionInfo | null> {
    if (!s?.user) return null
    const { data } = await sb.from('teachers').select('display_name').eq('id', s.user.id).maybeSingle()
    if (data) return { role: 'teacher', email: s.user.email ?? '', name: data.display_name }
    return { role: 'parent', email: s.user.email ?? '' }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const check = <R extends { data: any; error: { message: string } | null }>(r: R): NonNullable<R['data']> => {
    if (r.error) throw new Error(translate(r.error.message))
    return r.data
  }
  const flushMail = () => { sb.functions.invoke('mailer').catch(() => {}) }

  return {
    demo: false,
    async getSession() {
      const { data } = await sb.auth.getSession()
      return toInfo(data.session)
    },
    onSessionChange(cb) {
      const { data } = sb.auth.onAuthStateChange((e, s) => { if (e === 'PASSWORD_RECOVERY') recovery = true; setTimeout(async () => cb(await toInfo(s)), 0) })
      return () => data.subscription.unsubscribe()
    },
    async teacherSignIn(email, password) {
      check(await sb.auth.signInWithPassword({ email: email.trim(), password }))
    },
    async teacherSignUp({ email, password, name, school, code }) {
      const data = check(await sb.auth.signUp({
        email: email.trim(), password,
        options: { data: { role: 'teacher', display_name: name, school, signup_code: code } },
      }))
      return { needsConfirmation: !data.session }
    },
    async parentSendCode(email) {
      check(await sb.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } }))
    },
    async parentVerifyCode(email, code) {
      check(await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' }))
    },
    async signOut() { recovery = false; await sb.auth.signOut() },
    async teacherSendResetLink(email) {
      check(await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: location.origin + location.pathname }))
    },
    isPasswordRecovery() { return recovery },
    async changePassword(newPassword) {
      check(await sb.auth.updateUser({ password: newPassword }))
      recovery = false
    },

    async getTeacher() {
      return check(await sb.from('teachers').select('id,display_name,school,email').single()) as Teacher
    },
    async listStudents() {
      return check(await sb.from('students').select('id,last_name,first_name,class_name,parent_emails,parent_phone,invited_at')
        .order('class_name').order('last_name').order('first_name')) ?? []
    },
    async importStudents(rows, replace) {
      const { data: u } = await sb.auth.getUser()
      if (!u.user) throw new Error('Session expirée')
      if (replace) check(await sb.from('students').delete().eq('teacher_id', u.user.id))
      for (let i = 0; i < rows.length; i += 500) {
        check(await sb.from('students').insert(rows.slice(i, i + 500).map((r) => ({ ...r, teacher_id: u.user!.id }))))
      }
    },
    async inviteParents(ids) {
      const n = check(await sb.rpc('queue_invites', { p_students: ids })) as number
      flushMail()
      return n
    },
    async updateStudent(s) {
      const { id, invited_at: _i, ...rest } = s
      check(await sb.from('students').update(rest).eq('id', id))
    },
    async deleteStudent(id) { check(await sb.from('students').delete().eq('id', id)); flushMail() },
    async listSlots(from, to) {
      return check(await sb.from('slots').select('id,starts_at,ends_at,location,student_id,booked_at')
        .gte('starts_at', from).lt('starts_at', to).order('starts_at')) ?? []
    },
    async createSlots(slots) {
      const { data: u } = await sb.auth.getUser()
      if (!u.user) throw new Error('Session expirée')
      check(await sb.from('slots').insert(slots.map((s) => ({ ...s, teacher_id: u.user!.id }))))
    },
    async deleteSlot(id) { check(await sb.from('slots').delete().eq('id', id)); flushMail() },
    async releaseSlot(id) {
      check(await sb.from('slots').update({ student_id: null, booked_at: null, reminder_sent: false }).eq('id', id)); flushMail()
    },

    async teacherBook(studentId, target) {
      let slotId: string
      if ('slotId' in target) slotId = target.slotId
      else {
        const { data: u } = await sb.auth.getUser()
        if (!u.user) throw new Error('Session expirée')
        const row = check(await sb.from('slots').insert({ ...target.slot, teacher_id: u.user.id }).select('id').single()) as { id: string }
        slotId = row.id
      }
      const free = check(await sb.from('slots').select('id,student_id').eq('id', slotId).single()) as { student_id: string | null }
      if (free.student_id) throw new Error('Ce créneau est déjà pris.')
      // Un seul RDV à venir par élève : l'ancien est libéré (la famille est prévenue du changement)
      check(await sb.from('slots').update({ student_id: null, booked_at: null, reminder_sent: false })
        .eq('student_id', studentId).gt('starts_at', new Date().toISOString()).neq('id', slotId))
      check(await sb.from('slots').update({ student_id: studentId, booked_at: new Date().toISOString(), reminder_sent: false })
        .eq('id', slotId).is('student_id', null))
      flushMail()
    },
    async myChildren() { return check(await sb.rpc('my_children')) ?? [] },
    async parentSlots(studentId) { return check(await sb.rpc('parent_slots', { p_student: studentId })) ?? [] },
    async book(slotId, studentId) { check(await sb.rpc('book_slot', { p_slot: slotId, p_student: studentId })); flushMail() },
    async cancel(slotId) { check(await sb.rpc('cancel_booking', { p_slot: slotId })); flushMail() },
  }
}

function translate(msg: string): string {
  const m: Record<string, string> = {
    'Invalid login credentials': 'Adresse mail ou mot de passe incorrect.',
    'Email not confirmed': "Votre adresse n'est pas encore confirmée : cliquez sur le lien reçu par mail.",
    'Token has expired or is invalid': 'Code incorrect ou expiré. Demandez-en un nouveau.',
    'User already registered': 'Un compte existe déjà avec cette adresse.',
    'New password should be different': "Le nouveau mot de passe doit être différent de l'ancien.",
    'Auth session missing': 'Le lien a expiré. Redemandez un lien depuis « Mot de passe oublié ? ».',
    'Email link is invalid or has expired': 'Le lien a expiré. Redemandez un lien depuis « Mot de passe oublié ? ».',
    'Database error saving new user': "Code établissement invalide. Demandez-le à la direction.",
  }
  for (const k of Object.keys(m)) if (msg.includes(k)) return m[k]
  if (/rate limit|security purposes/i.test(msg)) return 'Trop de tentatives, patientez une minute avant de réessayer.'
  if (/Password should be/i.test(msg)) return 'Le mot de passe doit contenir au moins 8 caractères.'
  return msg
}
