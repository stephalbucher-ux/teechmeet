-- =====================================================================
--  Teachmeet : schéma de la base de données (Supabase / PostgreSQL)
--  À coller dans Supabase > SQL Editor > New query, puis "Run".
-- =====================================================================

-- ---------- Réglages ----------
create table if not exists public.app_settings (
  key   text primary key,
  value text
);
alter table public.app_settings enable row level security;
-- Aucun accès depuis le navigateur : seules les fonctions ci-dessous lisent cette table.

-- Code à donner aux enseignants pour qu'ils puissent créer leur compte.
-- CHANGEZ-LE avant de diffuser le site !
insert into public.app_settings (key, value)
values ('teacher_signup_code', 'CHANGEZ-MOI')
on conflict (key) do nothing;

-- ---------- Tables ----------
create table if not exists public.teachers (
  id           uuid primary key references auth.users on delete cascade,
  display_name text not null,
  school       text,
  email        text not null,
  created_at   timestamptz not null default now()
);

create table if not exists public.students (
  id            uuid primary key default gen_random_uuid(),
  teacher_id    uuid not null references public.teachers on delete cascade,
  last_name     text not null,
  first_name    text not null,
  class_name    text,
  parent_emails text[] not null default '{}',
  parent_phone  text,
  created_at    timestamptz not null default now()
);
create index if not exists students_teacher_idx on public.students (teacher_id);
create index if not exists students_parent_emails_idx on public.students using gin (parent_emails);

create table if not exists public.slots (
  id            uuid primary key default gen_random_uuid(),
  teacher_id    uuid not null references public.teachers on delete cascade,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  location      text,
  student_id    uuid references public.students on delete set null,
  booked_at     timestamptz,
  reminder_sent boolean not null default false,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists slots_teacher_idx on public.slots (teacher_id, starts_at);
create index if not exists slots_student_idx on public.slots (student_id);

-- File d'attente des mails (confirmation / annulation), vidée par la fonction "mailer".
create table if not exists public.outbox (
  id          bigint generated always as identity primary key,
  kind        text not null check (kind in ('booked', 'cancelled')),
  actor       text not null check (actor in ('parent', 'teacher')),
  slot_id     uuid not null,
  teacher_id  uuid not null,
  student_id  uuid,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  location    text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
alter table public.outbox enable row level security; -- aucun accès navigateur

-- ---------- Sécurité : chaque enseignant ne voit que ses données ----------
alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.slots    enable row level security;

-- Pas de droit d'insertion : un profil enseignant n'est créé que par le déclencheur
-- ci-dessous, après vérification du code établissement.
drop policy if exists "prof: son profil" on public.teachers;
drop policy if exists "prof: lire son profil" on public.teachers;
drop policy if exists "prof: modifier son profil" on public.teachers;
create policy "prof: lire son profil" on public.teachers
  for select using (id = auth.uid());
create policy "prof: modifier son profil" on public.teachers
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "prof: ses élèves" on public.students;
create policy "prof: ses élèves" on public.students
  for all using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

drop policy if exists "prof: ses créneaux" on public.slots;
create policy "prof: ses créneaux" on public.slots
  for all using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

-- Les parents n'ont AUCUN accès direct aux tables : ils passent par les fonctions ci-dessous,
-- qui ne leur montrent que leurs propres enfants et jamais le nom des autres familles.

-- ---------- Création automatique du profil enseignant ----------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  expected text;
begin
  if coalesce(new.raw_user_meta_data->>'role', '') = 'teacher' then
    select value into expected from app_settings where key = 'teacher_signup_code';
    if expected is not null and expected <> ''
       and coalesce(new.raw_user_meta_data->>'signup_code', '') <> expected then
      raise exception 'Code établissement invalide';
    end if;
    insert into teachers (id, display_name, school, email)
    values (new.id,
            coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), new.email),
            new.raw_user_meta_data->>'school',
            lower(new.email));
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Fonctions côté parent ----------
create or replace function public.current_email()
returns text language sql stable as $$
  select lower(coalesce(auth.jwt()->>'email', ''))
$$;

-- Les enfants rattachés à l'adresse mail du parent connecté
create or replace function public.my_children()
returns table (student_id uuid, first_name text, last_name text, class_name text,
               teacher_id uuid, teacher_name text, school text)
language sql stable security definer set search_path = public as $$
  select s.id, s.first_name, s.last_name, s.class_name, t.id, t.display_name, t.school
  from students s join teachers t on t.id = s.teacher_id
  where current_email() <> '' and current_email() = any (s.parent_emails)
  order by s.first_name
$$;

create or replace function public.is_my_child(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from students
                 where id = p_student and current_email() <> ''
                   and current_email() = any (parent_emails))
$$;

-- Les créneaux à venir de l'enseignant de cet enfant (libre / pris / le mien)
create or replace function public.parent_slots(p_student uuid)
returns table (slot_id uuid, starts_at timestamptz, ends_at timestamptz,
               location text, status text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_my_child(p_student) then
    raise exception 'Accès refusé';
  end if;
  return query
    select sl.id, sl.starts_at, sl.ends_at, sl.location,
           case when sl.student_id is null then 'free'
                when sl.student_id = p_student then 'mine'
                else 'taken' end
    from slots sl
    join students st on st.id = p_student
    where sl.teacher_id = st.teacher_id
      and (sl.starts_at > now() or sl.student_id = p_student)
    order by sl.starts_at;
end $$;

-- Réserver (ou changer pour) un créneau
create or replace function public.book_slot(p_slot uuid, p_student uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s slots%rowtype;
  t uuid;
begin
  if not is_my_child(p_student) then
    raise exception 'Accès refusé';
  end if;
  select teacher_id into t from students where id = p_student;
  select * into s from slots where id = p_slot for update;
  if not found or s.teacher_id <> t then
    raise exception 'Créneau introuvable';
  end if;
  if s.starts_at <= now() then
    raise exception 'Ce créneau est passé';
  end if;
  if s.student_id is not null then
    raise exception 'Désolé, ce créneau vient d''être pris';
  end if;
  -- Un seul rendez-vous à venir par enfant et par enseignant : on libère l'ancien
  update slots set student_id = null, booked_at = null, reminder_sent = false
   where teacher_id = t and student_id = p_student and starts_at > now();
  update slots set student_id = p_student, booked_at = now(), reminder_sent = false
   where id = p_slot;
end $$;

-- Annuler son rendez-vous
create or replace function public.cancel_booking(p_slot uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  s slots%rowtype;
begin
  select * into s from slots where id = p_slot for update;
  if not found or s.student_id is null or not is_my_child(s.student_id) then
    raise exception 'Accès refusé';
  end if;
  update slots set student_id = null, booked_at = null, reminder_sent = false where id = p_slot;
end $$;

-- ---------- Mails : on enregistre chaque réservation / annulation ----------
create or replace function public.queue_slot_mail()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  who text := case when auth.uid() is not null and auth.uid() = coalesce(new.teacher_id, old.teacher_id)
                   then 'teacher' else 'parent' end;
begin
  if tg_op = 'DELETE' then
    if old.student_id is not null and old.starts_at > now() then
      insert into outbox (kind, actor, slot_id, teacher_id, student_id, starts_at, ends_at, location)
      values ('cancelled', 'teacher', old.id, old.teacher_id, old.student_id, old.starts_at, old.ends_at, old.location);
    end if;
    return old;
  end if;
  if old.student_id is distinct from new.student_id then
    if old.student_id is not null and old.starts_at > now() then
      insert into outbox (kind, actor, slot_id, teacher_id, student_id, starts_at, ends_at, location)
      values ('cancelled', who, old.id, old.teacher_id, old.student_id, old.starts_at, old.ends_at, old.location);
    end if;
    if new.student_id is not null then
      insert into outbox (kind, actor, slot_id, teacher_id, student_id, starts_at, ends_at, location)
      values ('booked', who, new.id, new.teacher_id, new.student_id, new.starts_at, new.ends_at, new.location);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists slots_mail on public.slots;
create trigger slots_mail
  after update or delete on public.slots
  for each row execute function public.queue_slot_mail();

-- Utilisées uniquement par la fonction serveur "mailer" (clé secrète)
create or replace function public.claim_outbox()
returns setof public.outbox language sql security definer set search_path = public as $$
  update outbox set sent_at = now()
  where id in (select id from outbox where sent_at is null order by id limit 50 for update skip locked)
  returning *
$$;

create or replace function public.claim_reminders()
returns setof public.slots language sql security definer set search_path = public as $$
  update slots set reminder_sent = true
  where id in (select id from slots
               where student_id is not null and not reminder_sent
                 and starts_at > now() and starts_at <= now() + interval '24 hours'
               for update skip locked)
  returning *
$$;

-- ---------- Droits ----------
revoke all on function public.claim_outbox()     from public, anon, authenticated;
revoke all on function public.claim_reminders()  from public, anon, authenticated;
revoke all on function public.handle_new_user()  from public, anon, authenticated;
revoke all on function public.queue_slot_mail()  from public, anon, authenticated;
revoke all on function public.my_children()      from public, anon;
revoke all on function public.parent_slots(uuid) from public, anon;
revoke all on function public.book_slot(uuid, uuid) from public, anon;
revoke all on function public.cancel_booking(uuid)  from public, anon;
revoke all on function public.is_my_child(uuid)  from public, anon;
grant execute on function public.my_children()          to authenticated;
grant execute on function public.parent_slots(uuid)     to authenticated;
grant execute on function public.book_slot(uuid, uuid)  to authenticated;
grant execute on function public.cancel_booking(uuid)   to authenticated;
grant execute on function public.claim_outbox()         to service_role;
grant execute on function public.claim_reminders()      to service_role;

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
