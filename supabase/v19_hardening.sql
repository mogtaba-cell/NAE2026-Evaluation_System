-- v19: hardening before go-live
-- 1. An artwork can be in only one planned or live session of a round, even when two coordinators create sessions at
--    the same moment (found in load testing: both sessions got the same artworks). Checked in the database, under a
--    lock per artwork, so it holds for every way artworks are added to a session.
-- 2. Sign-in throttling: failed sign-ins are counted per username and per network address; too many in a short time
--    lock that username (or address) for 15 minutes.
-- 3. The helper that switches row security on for new tables can't be called by the public API role.

create or replace function nae_session_entry_guard() returns trigger language plpgsql set search_path = public as $$
declare v_round uuid; v_status text; v_clash text;
begin
  select round_id, status into v_round, v_status from nae_sessions where id = new.session_id;
  if v_status is null or v_status not in ('planned', 'live') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('nae-session-entry:' || new.entry_id::text, 0));
  select s.title into v_clash
    from nae_session_entries x join nae_sessions s on s.id = x.session_id
   where x.entry_id = new.entry_id and x.session_id <> new.session_id and s.round_id = v_round and s.status in ('planned', 'live')
   limit 1;
  if v_clash is not null then
    raise exception 'NAE_BUSY: this artwork is already in the session "%"', v_clash using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists nae_session_entry_guard on nae_session_entries;
create trigger nae_session_entry_guard before insert on nae_session_entries for each row execute function nae_session_entry_guard();

create table if not exists nae_login_failures (
  key text primary key,
  failures integer not null default 0,
  first_at timestamptz not null default now(),
  locked_until timestamptz
);
alter table nae_login_failures enable row level security;

-- count one failed sign-in; returns the time until which the key is locked (null when not locked)
create or replace function nae_login_failed(p_key text, p_max integer, p_window_minutes integer, p_lock_minutes integer)
returns timestamptz language plpgsql set search_path = public as $$
declare r nae_login_failures;
begin
  insert into nae_login_failures as f (key, failures, first_at) values (p_key, 1, now())
  on conflict (key) do update set
    failures = case when f.first_at < now() - make_interval(mins => p_window_minutes) then 1 else f.failures + 1 end,
    first_at = case when f.first_at < now() - make_interval(mins => p_window_minutes) then now() else f.first_at end
  returning * into r;
  if r.failures >= p_max then
    update nae_login_failures set locked_until = now() + make_interval(mins => p_lock_minutes), failures = 0, first_at = now() where key = p_key returning locked_until into r.locked_until;
    return r.locked_until;
  end if;
  return null;
end $$;
revoke all on function nae_login_failed(text, integer, integer, integer) from public, anon, authenticated;
revoke all on function nae_session_entry_guard() from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function nae_login_failed(text, integer, integer, integer) to service_role'; end if; end $$;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'rls_auto_enable') then
    execute 'revoke execute on function rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
