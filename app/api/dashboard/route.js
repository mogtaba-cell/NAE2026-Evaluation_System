import { route } from "@/lib/api";
export const maxDuration = 60;
import { db, q, qc, all } from "@/lib/db";
import { loadStructure } from "@/lib/structure";
import { outcomeCounts } from "@/lib/results";
import { scoringWork, uaeDay, uaeToday, pace } from "@/lib/progress";
import { myEvaluatorId } from "@/lib/perms";

export const GET = route("*", async ({ session, scope }) => {
  const S = await loadStructure();
  const { has, codes } = await scope(S);
  const now = Date.now();
  if (session.role === "evaluator") return evaluatorView(session, S, has);
  const counts = (await all(() => db().from("nae_v_entry_counts").select("*"))).filter(x => has(x.pathway_code));
  const total = counts.reduce((a, x) => a + x.n, 0), students = counts.reduce((a, x) => a + (x.students || 0), 0);
  const { count: schools } = await qc(db().from("nae_schools").select("id", { count: "exact", head: true }));
  const prog = await q(db().rpc("nae_scoring_progress"));
  const pathways = S.pathways.filter(p => has(p.code)).map(p => {
    const c = counts.filter(x => x.pathway_code === p.code); const n = c.reduce((a, x) => a + x.n, 0);
    const openR = Object.values(S.P[p.code].rounds).filter(r => r.status === "open").sort((a, b) => b.round_no - a.round_no)[0];
    const pr = openR ? prog.find(x => x.round_id === openR.id) : null;
    const st = {}; c.forEach(x => { st[x.status] = (st[x.status] || 0) + x.n; });
    return { code: p.code, name: p.name, entries: n, round: openR ? openR.round_no : null, roundStatus: openR ? "open" : (Object.values(S.P[p.code].rounds).some(r => r.status === "closed") ? "between" : "setup"), closes_on: openR?.closes_on, assigned: pr?.assigned || 0, submitted: pr?.submitted || 0, status: st };
  });
  const reviews = (await q(db().from("nae_reviews").select("id, entry_id, manager_id, status, due_at, reason, flagged_at, entry:nae_entries(code, title_en, pathway_code)").eq("status", "open").order("due_at"))).filter(r => has(r.entry?.pathway_code));
  const outcomes = await outcomeCounts(S, has);
  const out = { role: session.role, outcomes, total, students, schools, pathways, reviews: { open: reviews.length, overdue: reviews.filter(r => Date.parse(r.due_at) < now).length } };
  if (["admin", "storage", "coordinator", "leadership"].includes(session.role)) {
    const lg = (await all(() => db().from("nae_logistics").select("state, location, condition, damaged, needs_framing, collection_id, session_id, entry:nae_entries(coordinator_id, code, pathway_code)"))).filter(x => has(x.entry?.pathway_code));
    out.logistics = { total: lg.length, to_collect: lg.filter(x => x.state === "to_collect").length, received: lg.filter(x => x.state === "received").length, unbatched: lg.filter(x => x.state === "to_collect" && !x.collection_id).length, storage: lg.filter(x => x.state === "storage").length, coordinator: lg.filter(x => x.state === "coordinator").length, missing: lg.filter(x => x.state === "missing").length, damaged: lg.filter(x => x.damaged).length, framer: lg.filter(x => x.state === "framer").length, framing: lg.filter(x => x.needs_framing).length, returned: lg.filter(x => x.state === "returned").length, by: lg.reduce((m, x) => { m[x.state] = (m[x.state] || 0) + 1; return m; }, {}), pullSessions: new Set(lg.filter(x => ["requested", "picked"].includes(x.state)).map(x => x.session_id)).size, shelves: lg.filter(x => x.state === "storage").reduce((m, x) => { m[x.location || "Not shelved"] = (m[x.location || "Not shelved"] || 0) + 1; return m; }, {}) };
    if (session.role === "coordinator") { const mine = lg.filter(x => x.entry?.coordinator_id === session.sub); out.logistics.mineMissing = mine.filter(x => x.state === "missing").map(x => x.entry.code); }
  }
  const sessions = await q(db().from("nae_sessions").select("id, round_id, title, session_date, start_time, end_time, time_text, venue, status, coordinator_id, evaluator_ids, entries:nae_session_entries(entry_id)").order("session_date"));
  out.sessions = sessions.filter(s => has(S.roundById[s.round_id]?.pathway_code) && s.status !== "cancelled" && (session.role !== "coordinator" || s.coordinator_id === session.sub)).map(s => ({ ...s, count: s.entries.length, entries: undefined, mine: s.coordinator_id === session.sub }));
  if (session.role === "coordinator" && out.logistics) {
    const mine = new Set(sessions.filter(s => s.coordinator_id === session.sub).map(s => s.id));
    const lgm = (await q(db().from("nae_logistics").select("state, session_id").in("state", ["handed_over", "coordinator"]))).filter(x => mine.has(x.session_id));
    out.logistics.toMe = lgm.filter(x => x.state === "handed_over").length; out.logistics.withMe = lgm.filter(x => x.state === "coordinator").length;
  }
  // corrections waiting on coordinators (contacting schools for the right file or details)
  if (["admin", "coordinator", "management"].includes(session.role)) {
    const cs = (await q(db().from("nae_corrections").select("id, reason, note, opened_at, coordinator_id, entry:nae_entries(code, title_en, pathway_code, coordinator_id)").eq("status", "open").order("opened_at"))).filter(c => c.entry && (session.role === "coordinator" || has(c.entry.pathway_code)));
    const mine = session.role === "coordinator" ? cs.filter(c => c.coordinator_id === session.sub) : cs;
    out.corrections = { open: mine.length, late: mine.filter(c => Date.now() - Date.parse(c.opened_at) > 3 * 86400000).length, list: mine.slice(0, 12).map(c => ({ id: c.id, code: c.entry.code, title: c.entry.title_en, note: c.note, at: c.opened_at })) };
  }
  // rounds still open after their closing date (dates don't close rounds by themselves)
  const today = new Date().toISOString().slice(0, 10);
  out.lateRounds = S.rounds.filter(r => has(r.pathway_code) && r.status === "open" && r.closes_on && r.closes_on < today).map(r => ({ id: r.id, pathway: S.P[r.pathway_code]?.name, round_no: r.round_no, closes_on: r.closes_on }));
  if (session.role === "admin") {
    const [unalloc, nofiles, unmatched, toCollect] = await Promise.all([
      qc(db().from("nae_entries").select("pathway_code", { count: "exact" }).is("coordinator_id", null).in("pathway_code", codes.length ? codes : ["-"]).limit(5000)),
      qc(db().from("nae_entries").select("id", { count: "exact", head: true }).eq("files_count", 0).in("pathway_code", codes.length ? codes : ["-"])),
      qc(db().from("nae_unmatched_folders").select("path_key", { count: "exact", head: true })),
      qc(db().from("nae_collections").select("id", { count: "exact", head: true }).eq("status", "scheduled").in("pathway_code", codes.length ? codes : ["-"]))
    ]);
    const byPw = {}; unalloc.data.forEach(x => { byPw[x.pathway_code] = (byPw[x.pathway_code] || 0) + 1; });
    out.attention = { unallocated: byPw, nofiles: nofiles.count, unmatched: unmatched.count, collectionsScheduled: toCollect.count, oldestOverdue: reviews.find(r => Date.parse(r.due_at) < now) || null };
    const act = await q(db().from("nae_audit").select("*").neq("action", "Signed in").order("at", { ascending: false }).limit(6));
    const eids = [...new Set(act.filter(x => x.object_type === "entry" && x.object_id).map(x => x.object_id))];
    const ecodes = eids.length ? await q(db().from("nae_entries").select("id, code").in("id", eids)) : [];
    out.activity = act.map(x => ({ ...x, entry_code: ecodes.find(c => c.id === x.object_id)?.code || null }));
  }
  if (session.role === "coordinator") {
    const mine = await all(() => db().from("nae_entries").select("id, code, title_en, status, current_round, files_count, school_id, school:nae_schools(name), results:nae_results(round_no, passed, complete)").eq("coordinator_id", session.sub).in("pathway_code", codes.length ? codes : ["-"]));
    const st = {}; mine.forEach(e => { const k = `${e.current_round}:${e.status}`; st[k] = (st[k] || 0) + 1; });
    const cols = await q(db().from("nae_collections").select("id, code, scheduled_on, status, school:nae_schools(name), items:nae_logistics(entry_id, entry:nae_entries(coordinator_id))").eq("status", "scheduled"));
    const r2pass = mine.filter(e => (e.results || []).some(r => r.round_no === 2 && r.complete && r.passed)).length;
    out.mine = { entries: mine.length, schools: new Set(mine.map(e => e.school_id)).size, status: st, r2passed: r2pass, nofiles: mine.filter(e => !e.files_count).slice(0, 12), collections: cols.filter(c => c.items.some(i => i.entry?.coordinator_id === session.sub)).map(c => ({ id: c.id, code: c.code, scheduled_on: c.scheduled_on, school: c.school?.name, count: c.items.length })) };
  }
  // ---------- evaluation pipeline, today, pace per pathway, evaluators with the most left ----------
  if (["admin", "management", "leadership", "coordinator"].includes(session.role)) {
    const inPw = codes.length ? codes : ["-"];
    const cnt = (no, passed) => { let qy = db().from("nae_results").select("entry_id, entry:nae_entries!inner(pathway_code)", { count: "exact", head: true }).eq("round_no", no).eq("complete", true).in("entry.pathway_code", inPw); if (passed) qy = qy.eq("passed", true); return qc(qy).then(r => r.count || 0); };
    const [r1, r1p, r2, r2p] = await Promise.all([cnt(1), cnt(1, true), cnt(2), cnt(2, true)]);
    const inReview = counts.filter(x => x.status === "review").reduce((a, x) => a + x.n, 0);
    const openRounds = S.rounds.filter(r => has(r.pathway_code) && r.status === "open");
    const work = await scoringWork(openRounds.map(r => r.id));
    const today = uaeToday(), yday = uaeToday(1), since3 = uaeToday(3);
    const sub = work.submitted.filter(x => x.submitted_at);
    out.pipeline = { artworks: total, r1Scored: r1, shortlisted: r1p, r2Scored: r2, selected: r2p, inReview, scoresToday: sub.filter(x => uaeDay(x.submitted_at) === today).length, scoresYesterday: sub.filter(x => uaeDay(x.submitted_at) === yday).length };
    // pathway cards: the open round's scores and pace
    out.pathways = out.pathways.map(p => {
      const works = openRounds.filter(x => x.pathway_code === p.code).sort((a, b) => a.round_no - b.round_no).map(r => {
        const tk = work.tasks.filter(t => t.round_id === r.id); const keys = new Set(tk.map(t => `${t.round_id}:${t.entry_id}:${t.evaluator_id}`));
        const submitted = tk.filter(t => work.done.has(`${t.round_id}:${t.entry_id}:${t.evaluator_id}`)).length;
        const mine = sub.filter(x => x.round_id === r.id && keys.has(`${x.round_id}:${x.entry_id}:${x.evaluator_id}`));
        const recent3 = mine.filter(x => uaeDay(x.submitted_at) > since3 && uaeDay(x.submitted_at) <= today).length;
        return { round: r.round_no, closes_on: r.closes_on, expected: tk.length, submitted, today: mine.filter(x => uaeDay(x.submitted_at) === today).length, evaluators: new Set(tk.map(t => t.evaluator_id)).size, pace: pace({ expected: tk.length, submitted, recent3, closes_on: r.closes_on }) };
      });
      return { ...p, works };
    });
    // today: sessions today or live, and overdue ones
    const evName = Object.fromEntries((await q(db().from("nae_evaluators").select("id, name"))).map(v => [v.id, v.name]));
    const mineOnly = session.role === "coordinator";
    out.today = work.sessions.filter(s => (!mineOnly || s.coordinator_id === session.sub) && (s.status === "live" || (s.status === "planned" && s.session_date && s.session_date <= today))).map(s => {
      const exp = s.entries.length * (s.evaluator_ids || []).length; const set = new Set(s.entries);
      const got = sub.filter(x => x.round_id === s.round_id && set.has(x.entry_id) && (s.evaluator_ids || []).includes(x.evaluator_id)).length;
      return { id: s.id, title: s.title, session_date: s.session_date, start_time: s.start_time, end_time: s.end_time, time_text: s.time_text, venue: s.venue, status: s.status, artworks: s.entries.length, evaluators: (s.evaluator_ids || []).map(v => evName[v]).filter(Boolean), expected: exp, submitted: got, pathway: S.P[S.roundById[s.round_id]?.pathway_code]?.name };
    }).sort((a, b) => (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1) || String(a.session_date).localeCompare(String(b.session_date)));
    out.activeToday = new Set(sub.filter(x => uaeDay(x.submitted_at) === today).map(x => x.evaluator_id)).size;
    // evaluators with the most left in open rounds (online and in sessions)
    if (session.role !== "coordinator") {
      const left = {}, last = {};
      work.tasks.forEach(t => { if (!work.done.has(`${t.round_id}:${t.entry_id}:${t.evaluator_id}`)) left[t.evaluator_id] = (left[t.evaluator_id] || 0) + 1; else left[t.evaluator_id] = left[t.evaluator_id] || 0; });
      sub.forEach(x => { if (!last[x.evaluator_id] || x.submitted_at > last[x.evaluator_id]) last[x.evaluator_id] = x.submitted_at; });
      const tot = {}; work.tasks.forEach(t => { tot[t.evaluator_id] = (tot[t.evaluator_id] || 0) + 1; });
      out.withWork = Object.keys(tot).length;
      out.behind = Object.entries(left).filter(([, n]) => n > 0).map(([id, n]) => ({ name: evName[id] || "Evaluator", left: n, total: tot[id], last: last[id] || null, idle: !last[id] || now - Date.parse(last[id]) > 3 * 864e5 })).sort((a, b) => b.left - a.left).slice(0, 8);
    }
  }
  if (session.role === "management") {
    const mine = (await q(db().from("nae_reviews").select("id, status, due_at, decided_at, reason, entry:nae_entries(code, title_en, pathway_code)").eq("manager_id", session.sub).order("due_at"))).filter(r => has(r.entry?.pathway_code));
    out.mine = { open: mine.filter(r => r.status === "open"), decided: mine.filter(r => r.status !== "open").length, overridden: mine.filter(r => r.status === "overridden").length };
  }
  return out;
});

// ---------- the evaluator's own dashboard ----------
async function evaluatorView(session, S, has) {
  const ev = await myEvaluatorId(session);
  if (!ev) return { role: "evaluator", linked: false };
  const open = S.rounds.filter(r => has(r.pathway_code) && r.status === "open");
  const work = await scoringWork(open.map(r => r.id));
  const k = t => `${t.round_id}:${t.entry_id}:${t.evaluator_id}`;
  const mine = work.tasks.filter(t => t.evaluator_id === ev);
  const rounds = open.map(r => {
    const all = work.tasks.filter(t => t.round_id === r.id); const my = mine.filter(t => t.round_id === r.id);
    if (!my.length) return null;
    return { id: r.id, pathway: S.P[r.pathway_code]?.name, round_no: r.round_no, closes_on: r.closes_on, mine: my.length, myDone: my.filter(t => work.done.has(k(t))).length, online: my.filter(t => !t.session_id).length, panel: all.length, panelDone: all.filter(t => work.done.has(k(t))).length };
  }).filter(Boolean);
  const today = uaeToday();
  const sessions = work.sessions.filter(s => (s.evaluator_ids || []).includes(ev) && s.status !== "done").map(s => {
    const set = new Set(s.entries);
    return { id: s.id, title: s.title, session_date: s.session_date, start_time: s.start_time, end_time: s.end_time, time_text: s.time_text, venue: s.venue, status: s.status, artworks: s.entries.length, self: (s.self_ids || []).includes(ev), myDone: work.submitted.filter(x => x.evaluator_id === ev && x.round_id === s.round_id && set.has(x.entry_id)).length, pathway: S.P[S.roundById[s.round_id]?.pathway_code]?.name, today: s.session_date === today };
  }).sort((a, b) => (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1) || String(a.session_date).localeCompare(String(b.session_date)));
  const my = work.submitted.filter(x => x.evaluator_id === ev && x.submitted_at).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
  const since7 = uaeToday(7);
  const recentIds = my.slice(0, 6).map(x => x.entry_id);
  const ents = recentIds.length ? await q(db().from("nae_entries").select("id, code, title_en, title_ar").in("id", recentIds)) : [];
  const { count: allTime } = await qc(db().from("nae_scores").select("id", { count: "exact", head: true }).eq("evaluator_id", ev).eq("status", "submitted"));
  return {
    role: "evaluator", linked: true,
    totals: { mine: mine.length, done: mine.filter(t => work.done.has(k(t))).length, online: mine.filter(t => !t.session_id).length, onlineDone: mine.filter(t => !t.session_id && work.done.has(k(t))).length, today: my.filter(x => uaeDay(x.submitted_at) === today).length, week: my.filter(x => uaeDay(x.submitted_at) > since7).length, allTime: allTime || 0 },
    rounds, sessions,
    recent: my.slice(0, 6).map(x => { const e = ents.find(y => y.id === x.entry_id) || {}; const r = S.roundById[x.round_id]; return { code: e.code, title_en: e.title_en, title_ar: e.title_ar, at: x.submitted_at, round_no: r?.round_no }; })
  };
}
