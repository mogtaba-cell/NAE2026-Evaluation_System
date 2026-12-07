-- NAE test data reset (Dec 7) and sample data. Run after v18_rubrics_2026_v2.sql.
create schema if not exists nae_backup_20261207;
create table nae_backup_20261207.sessions as select * from nae_sessions;
create table nae_backup_20261207.session_entries as select * from nae_session_entries;
create table nae_backup_20261207.scores as select * from nae_scores;
create table nae_backup_20261207.results as select * from nae_results;
create table nae_backup_20261207.reviews as select * from nae_reviews;
create table nae_backup_20261207.assignments as select * from nae_assignments;
create table nae_backup_20261207.logistics as select * from nae_logistics;
create table nae_backup_20261207.logistics_events as select * from nae_logistics_events;
create table nae_backup_20261207.collections as select * from nae_collections;
create table nae_backup_20261207.collection_visits as select * from nae_collection_visits;
create table nae_backup_20261207.collection_photos as select * from nae_collection_photos;
create table nae_backup_20261207.handling as select * from nae_handling;
create table nae_backup_20261207.plans as select * from nae_plans;
create table nae_backup_20261207.returns as select * from nae_returns;
create table nae_backup_20261207.proof as select * from nae_proof;
create table nae_backup_20261207.corrections as select * from nae_corrections;
create table nae_backup_20261207.correction_log as select * from nae_correction_log;
create table nae_backup_20261207.entries as select * from nae_entries;
revoke all on schema nae_backup_20261207 from anon, authenticated;

-- delete every evaluation and artwork movement (artworks, schools, students, files, accounts, evaluators, rooms, shelves and venues stay)
delete from nae_correction_log; delete from nae_hidden_files; delete from nae_corrections; delete from nae_correction_schools;
delete from nae_proof; delete from nae_reviews; delete from nae_entry_comments; delete from nae_score_history;
delete from nae_scores; delete from nae_results; delete from nae_assignments;
delete from nae_logistics_events; delete from nae_collection_photos; delete from nae_collection_visits;
delete from nae_handling; delete from nae_returns; delete from nae_photo_files; delete from nae_logistics; delete from nae_plans; delete from nae_collections;
delete from nae_session_entries; delete from nae_sessions;
update nae_entries set current_round = 1, status = 'to_score', not_visible_at = null, not_visible_by = null, not_visible_round = null, not_visible_note = null, rubric_variant = null, updated_at = now()
  where pathway_code in ('VA','DA','LA','PA') and status <> 'withdrawn';
-- DA-AN-0006 got the default text in the November test: put its own text back
update nae_entries e set title_en = b.title_en, title_ar = b.title_ar, description_en = b.description_en, description_ar = b.description_ar, manual_fields = b.manual_fields
  from nae_backup_20261110.entries b where b.id = e.id and e.code = 'DA-AN-0006' and e.title_en = 'Untitled artwork';
update nae_rounds set status = 'open', closed_at = null where pathway_code in ('VA','DA','LA','PA');
insert into nae_audit (actor_name, actor_role, action, object_type, detail) values ('System (test setup)', 'system', 'Test data reset', 'program', 'All evaluations, collections, logistics, handling, returns, photography plans, proofreading and corrections cleared on request. Backup in schema nae_backup_20261207.');

-- helpers
create temp table k(n text primary key, id uuid);
insert into k select username, id from nae_accounts where username in ('barry','ratwah','razan','sara','faris');
insert into k select a.username, e.id from nae_evaluators e join nae_accounts a on a.id = e.account_id;
insert into k select lower(replace(name, ' ', '')), id from nae_venues;
create function pg_temp.k(t text) returns uuid language sql as $f$ select id from k where n = t $f$;
create function pg_temp.ks(t text) returns uuid[] language sql as $f$ select coalesce(array_agg(pg_temp.k(x) order by o), '{}') from unnest(string_to_array(nullif(t, ''), ',')) with ordinality u(x, o) $f$;
create function pg_temp.eid(c text) returns uuid language sql as $f$ select id from nae_entries where code = c $f$;
create function pg_temp.rid(p text, r int) returns uuid language sql as $f$ select id from nae_rounds where pathway_code = p and round_no = r $f$;
create temp table ss(n text primary key, id uuid default gen_random_uuid());
create function pg_temp.s(t text) returns uuid language sql as $f$ select id from ss where n = t $f$;
create function pg_temp.sess(key text, path text, rnd int, title text, d date, st text, coord text, evs text, selfs text, ven text, codes text) returns void language plpgsql as $f$
begin
  insert into ss(n) values (key);
  insert into nae_sessions (id, round_id, title, session_date, start_time, end_time, venue_id, venue, coordinator_id, evaluator_ids, self_ids, status, created_at)
    select pg_temp.s(key), pg_temp.rid(path, rnd), title, d, '09:00', '17:00', v.id, v.name, pg_temp.k(coord), pg_temp.ks(evs), pg_temp.ks(selfs), st, now() - case when st = 'done' then interval '5 days' else interval '0' end
    from nae_venues v where v.id = pg_temp.k(ven);
  if not found then raise exception 'session % not created (venue %)', key, ven; end if;
  insert into nae_session_entries (session_id, entry_id, position) select pg_temp.s(key), pg_temp.eid(c), o - 1 from unnest(string_to_array(codes, ',')) with ordinality u(c, o);
end $f$;
-- a finished score set: every team member's total near p_t; result complete and passed
create function pg_temp.seed(p_code text, p_round int, p_session uuid, p_evs uuid[], p_t int, p_by uuid, p_at timestamptz) returns void language plpgsql as $f$
declare e record; r record; v record; n int; i int; tot int; sc jsonb; sig text; g text; has_id boolean; ans jsonb;
begin
  select * into e from nae_entries where code = p_code; if e.id is null then raise exception 'no entry %', p_code; end if;
  select * into r from nae_rounds where pathway_code = e.pathway_code and round_no = p_round;
  select rv.* into v from nae_subpathways sp join nae_rubric_versions rv on rv.rubric_id = case when p_round = 1 then sp.rubric_r1 else coalesce(sp.rubric_r2, sp.rubric_r1) end and rv.status = 'published'
    where sp.pathway_code = e.pathway_code and sp.code = e.sub_code order by rv.version desc limit 1;
  n := array_length(p_evs, 1);
  has_id := exists (select 1 from jsonb_array_elements(coalesce(v.questions, '[]'::jsonb)) q where q->>'key' = 'identity');
  ans := case when has_id then '{"identity": true}'::jsonb else '{}'::jsonb end;
  for i in 1..n loop
    tot := p_t + (i - 2) * 2;
    select jsonb_object_agg(c->>'key', tot) into sc from jsonb_array_elements(v.criteria) c;
    insert into nae_scores (round_id, entry_id, evaluator_id, rubric_version_id, scores, national_identity, total, status, entered_by, session_id, submitted_at, updated_at, answers, to_review)
      values (r.id, e.id, p_evs[i], v.id, sc, case when has_id then true end, tot, 'submitted', p_by, p_session, p_at, p_at, ans, false);
  end loop;
  select string_agg(evaluator_id || ':' || total || ':' || coalesce(national_identity::text, 'null'), '|' order by evaluator_id || ':' || total) into sig from nae_scores where entry_id = e.id and round_id = r.id;
  select b->>'grade' into g from jsonb_array_elements(v.grade_bands) b where (b->>'min')::int <= p_t order by (b->>'min')::int desc limit 1;
  insert into nae_results (entry_id, round_no, round_id, team, final, grade, identity_yes, scored, needed, complete, passed, locked, flag, updated_at, rubric_version_id, scores_sig)
    values (e.id, p_round, r.id, p_t, p_t, g, case when has_id then true end, n, n, true, true, false, null, p_at, v.id, sig);
end $f$;

-- Barry's school: one batch of Round 2 physical Visual Arts artworks, collected and stored
update nae_entries set coordinator_id = pg_temp.k('barry'), updated_at = now() where pathway_code = 'VA' and school_id = (select id from nae_schools where esis = '9139' limit 1);
select pg_temp.sess('vaR1', 'VA', 1, 'Visual Arts · Round 1 · Al Dhafra Muwaiji (finished)', '2026-12-01', 'done', 'barry', 'najat.makki,fatima.alsuwaidi,hamad.alshamsi', '', 'gvchall1', 'VA-PD-0031,VA-PD-0032,VA-PD-0033,VA-TC-0011,VA-TC-0012');
select pg_temp.seed(c, 1, pg_temp.s('vaR1'), pg_temp.ks('najat.makki,fatima.alsuwaidi,hamad.alshamsi'), t, pg_temp.k('barry'), '2026-12-01 11:00+04')
  from (values ('VA-PD-0031', 82), ('VA-PD-0032', 74), ('VA-PD-0033', 88), ('VA-TC-0011', 70), ('VA-TC-0012', 79)) v(c, t);
update nae_entries set current_round = 2, status = 'to_score', updated_at = now() where code in ('VA-PD-0031','VA-PD-0032','VA-PD-0033','VA-TC-0011','VA-TC-0012');
create temp table col as select gen_random_uuid() id;
insert into nae_collections (id, code, school_id, scheduled_on, status, checked_in_by, checked_in_at, location_id)
  select (select id from col), 'CB-9139-TEST', (select id from nae_schools where esis = '9139' limit 1), '2026-12-03', 'checked_in', pg_temp.k('barry'), '2026-12-03 10:30+04', (select id from nae_locations where active order by label limit 1);
insert into nae_logistics (entry_id, collection_id, state, location_id, location, collected_on, collected_by, damaged, updated_at)
  select e.id, (select id from col), 'storage', l.id, l.label, '2026-12-03', 'Barry', false, '2026-12-03 11:00+04'
  from nae_entries e, (select id, label from nae_locations where active order by label limit 1) l where e.code in ('VA-PD-0031','VA-PD-0032','VA-PD-0033','VA-TC-0011','VA-TC-0012');
insert into nae_logistics_events (actor_id, actor_name, at, entry_id, action, from_state, to_state, location, ref_type, ref_id, note)
  select pg_temp.k('barry'), 'Barry', '2026-12-03 10:30+04'::timestamptz, entry_id, 'Received from the school', 'to_collect', 'received', null, 'collection', collection_id, 'CB-9139-TEST' from nae_logistics where collection_id = (select id from col)
  union all
  select pg_temp.k('barry'), 'Barry', '2026-12-03 11:00+04'::timestamptz, entry_id, 'Stored (room, shelf and row)', 'received', 'storage', location, 'collection', collection_id, null from nae_logistics where collection_id = (select id from col);

-- evaluation sessions: some where the coordinator types every evaluator's scores, some where evaluators type their own
select pg_temp.sess('va1', 'VA', 1, 'Visual Arts · Round 1 · Coordinator enters scores', '2026-12-08', 'live', 'barry', 'najat.makki,fatima.alsuwaidi,hamad.alshamsi', '', 'gvchall1', 'VA-PH-0001,VA-PH-0003,VA-PD-0005,VA-CA-0003,VA-TC-0013,VA-PD-0014');
select pg_temp.sess('va2', 'VA', 1, 'Visual Arts · Round 1 · Evaluators enter their own scores', '2026-12-08', 'live', 'sara', 'najat.makki,fatima.alsuwaidi,hamad.alshamsi', 'najat.makki,fatima.alsuwaidi,hamad.alshamsi', 'gvchall2', 'VA-PH-0004,VA-PH-0006,VA-PD-0007,VA-CA-0001,VA-TC-0006');
select pg_temp.sess('da1', 'DA', 1, 'Digital Arts · Round 1 · Evaluators enter their own scores', '2026-12-08', 'live', 'ratwah', 'feryal.alalbastaki,naser.haji,nayla.alahbabi', 'feryal.alalbastaki,naser.haji,nayla.alahbabi', 'gvclab2', 'DA-AN-0001,DA-AN-0004,DA-G2-0003,DA-GD-0001,DA-GD-0004');
select pg_temp.sess('da2', 'DA', 1, 'Digital Arts · Round 1 · Coordinator enters scores', '2026-12-09', 'planned', 'ratwah', 'feryal.alalbastaki,naser.haji,nayla.alahbabi', '', 'gvclab2', 'DA-AN-0005,DA-G2-0001,DA-GD-0002');
select pg_temp.sess('pa1', 'PA', 1, 'Performing Arts · Round 1 · Coordinator enters scores', '2026-12-08', 'live', 'razan', 'aisha.alzaabi,khulooud.aljaberi,najat.maki', '', 'gvctheatre', 'PA-NA-0001,PA-NA-0002,PA-TE-0001,PA-TE-0003,PA-ET-0001,PA-DR-0001');
select pg_temp.sess('pa2', 'PA', 1, 'Performing Arts · Round 1 · Evaluators enter their own scores', '2026-12-09', 'planned', 'faris', 'aisha.alzaabi,khulooud.aljaberi,najat.maki', 'aisha.alzaabi,khulooud.aljaberi,najat.maki', 'gvctheatre', 'PA-NA-0005,PA-TE-0004,PA-ET-0004,PA-DR-0005');
select pg_temp.sess('la1', 'LA', 1, 'Literary Arts · Round 1 · Evaluators enter their own scores', '2026-12-08', 'live', 'ratwah', 'jalal,shaikha', 'jalal,shaikha', 'gvchall2', 'LA-CP-0001,LA-NP-0001,LA-CP-0002,LA-SS-0001,LA-PL-0001,LA-NP-0003');
select pg_temp.sess('la2', 'LA', 1, 'Literary Arts · Round 1 · Coordinator enters scores', '2026-12-08', 'live', 'ratwah', 'jalal,shaikha', '', 'gvchall2', 'LA-CP-0005,LA-NP-0005,LA-SS-0003,LA-PL-0003');
insert into nae_audit (actor_name, actor_role, action, object_type, detail) values ('System (test setup)', 'system', 'Test data created', 'program', 'One collected Round 2 physical Visual Arts batch for Barry (Al Dhafra Muwaiji, 5 artworks) and 8 evaluation sessions (coordinator-entered and evaluator-entered).');
select (select count(*) from nae_sessions) sessions, (select count(*) from nae_scores) scores, (select count(*) from nae_results) results, (select count(*) from nae_logistics) logistics, (select count(*) from nae_collections) collections, (select count(*) from nae_assignments) assignments;
