-- One login: batch rooms are owned by Training Portal users, identified by lower-cased e-mail.
-- Run once, after supabase-09-portal-typing.sql and before deploying the matching app-api version.
-- It is safe to re-run. Nothing is deleted; the legacy staff tables stay in place unused.
begin;

-- Room owners were staff ids (STF_01 ...). Portal users are identified by e-mail, so the foreign key to public.staff goes.
alter table public.batch_rooms drop constraint if exists batch_rooms_trainer_id_fkey;

-- Point existing rooms (and their trainees and results) at the same person's portal identity, matched by login e-mail.
update public.batch_rooms r
   set trainer_id = lower(s.login_email)
  from public.staff s
 where r.trainer_id = s.staff_id
   and s.login_email is not null
   and exists (select 1 from public.users u where lower(u.email) = lower(s.login_email));

update public.trainees t
   set trainer_id = r.trainer_id
  from public.batch_rooms r
 where t.room_code = r.room_code and r.trainer_id like '%@%' and t.trainer_id is distinct from r.trainer_id;

update public.results_log l
   set trainer_id = r.trainer_id
  from public.batch_rooms r
 where l.room_code = r.room_code and r.trainer_id like '%@%' and l.trainer_id is distinct from r.trainer_id;

create index if not exists batch_rooms_trainer_idx on public.batch_rooms (trainer_id);

commit;
