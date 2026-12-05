-- =====================================================================
--  Teachmeet : mise à jour n°2 — invitations des parents par mail
--  À coller dans Supabase > SQL Editor > New query, puis "Run".
--  (Déjà incluse dans schema.sql pour une nouvelle installation.)
-- =====================================================================
alter table public.students add column if not exists invited_at timestamptz;

alter table public.outbox drop constraint if exists outbox_kind_check;
alter table public.outbox add constraint outbox_kind_check
  check (kind in ('booked', 'cancelled', 'invite'));
alter table public.outbox alter column slot_id   drop not null;
alter table public.outbox alter column starts_at drop not null;
alter table public.outbox alter column ends_at   drop not null;

-- L'enseignant demande l'envoi d'une invitation aux parents de certains élèves
create or replace function public.queue_invites(p_students uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  if not exists (select 1 from teachers where id = auth.uid()) then
    raise exception 'Accès refusé';
  end if;
  insert into outbox (kind, actor, teacher_id, student_id)
  select 'invite', 'teacher', s.teacher_id, s.id
  from students s
  where s.teacher_id = auth.uid() and s.id = any (p_students)
    and cardinality(s.parent_emails) > 0;
  get diagnostics n = row_count;
  update students set invited_at = now()
   where teacher_id = auth.uid() and id = any (p_students) and cardinality(parent_emails) > 0;
  return n;
end $$;

revoke all on function public.queue_invites(uuid[]) from public, anon;
grant execute on function public.queue_invites(uuid[]) to authenticated;
