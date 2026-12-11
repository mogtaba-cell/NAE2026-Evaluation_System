import { route } from "@/lib/api";
import { db, q, allPar } from "@/lib/db";
import { loadStructure } from "@/lib/structure";
import { gradeKey, gradeSort } from "@/lib/grades";
import { gradeNum, cycleOfGrade, CYCLES } from "@/lib/winners";
export const maxDuration = 60;

// Analytics (admin, management, HQ). Filters: pathway, sub, type (school type), region, outcome. Every chart and
// tile follows the filters; the people's progress follows the pathway filter only.
const OUTCOMES = {
  r1_scored: "Round 1 scored", shortlisted: "Shortlisted (passed Round 1)", not_shortlisted: "Not shortlisted",
  selected: "Selected (passed Round 2)", review: "In management review", corrections: "With a correction open"
};
const UAE = ["uae", "u.a.e", "united arab emirates", "emirati", "emirates", "الإمارات", "الامارات", "اماراتي", "إماراتي"];
const isUae = n => { const s = String(n || "").trim().toLowerCase(); return !!s && UAE.some(t => s.includes(t)); };
const tidy = v => String(v ?? "").trim() || "Not given";
const rows = m => Object.entries(m).map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
const add = (m, k, by = 1) => { m[k] = (m[k] || 0) + by; };
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export const GET = route(["admin", "management", "leadership"], async ({ url, scope }) => {
  const S = await loadStructure();
  const { has, codes, program } = await scope(S);
  const sp = k => String(url.searchParams.get(k) || "").trim();
  const f = { pathway: has(sp("pathway")) ? sp("pathway") : "", sub: sp("sub"), type: sp("type"), region: sp("region"), outcome: OUTCOMES[sp("outcome")] ? sp("outcome") : "" };
  const now = Date.now(), DAY = 864e5;
  const pwCodes = codes.filter(c => !f.pathway || c === f.pathway);
  const inList = pwCodes.length ? pwCodes : ["-"];
  const roundIds = S.rounds.filter(r => pwCodes.includes(r.pathway_code)).map(r => r.id);
  const rIn = roundIds.length ? roundIds : ["00000000-0000-0000-0000-000000000000"];

  const [entries, results, schools, students, reviews, corrections, sessions, sesEntries, assignments, scores, accounts, evaluators, proof] = await Promise.all([
    allPar("nae_entries", "id, pathway_code, sub_code, school_id, current_round, status, coordinator_id", { filter: x => x.in("pathway_code", inList) }),
    allPar("nae_results", "entry_id, round_no, complete, passed, grade", { order: ["entry_id", "round_no"] }),
    allPar("nae_schools", "id, name, region, school_type"),
    allPar("nae_entry_students", "entry_id, esis, name_en, grade, nationality, gender"),
    allPar("nae_reviews", "id, entry_id, manager_id, status, due_at, decided_at"),
    allPar("nae_corrections", "id, entry_id, coordinator_id, requested_by_id, requested_role, status"),
    q(db().from("nae_sessions").select("id, round_id, status, coordinator_id, evaluator_ids").in("round_id", rIn)),
    allPar("nae_session_entries", "session_id, entry_id", { order: ["session_id", "entry_id"] }),
    allPar("nae_assignments", "round_id, entry_id, evaluator_id", { filter: x => x.in("round_id", rIn) }),
    allPar("nae_scores", "round_id, entry_id, evaluator_id, status, submitted_at", { filter: x => x.in("round_id", rIn) }),
    q(db().from("nae_accounts").select("id, display_name, role, active").in("role", ["coordinator", "management", "proofreader", "reviewer"])),
    q(db().from("nae_evaluators").select("id, name, account_id, active")),
    allPar("nae_proof", "entry_id, status, proofreader_id, reviewer_id", { order: "entry_id" })
  ]);

  const schoolById = Object.fromEntries(schools.map(s => [s.id, s]));
  const res = {}; results.forEach(r => { res[r.entry_id + ":" + r.round_no] = r; });
  const rOf = (id, n) => res[id + ":" + n];
  const openCorr = new Set(corrections.filter(c => c.status === "open").map(c => c.entry_id));
  const subName = (pw, code) => (S.P[pw]?.subs.find(s => s.code === code) || {}).name || code || "Not given";

  // ---------- filters ----------
  const allE = entries;
  const outcomeOk = e => {
    const r1 = rOf(e.id, 1), r2 = rOf(e.id, 2);
    switch (f.outcome) {
      case "r1_scored": return !!r1?.complete;
      case "shortlisted": return !!(r1?.complete && r1.passed);
      case "not_shortlisted": return !!(r1?.complete && !r1.passed);
      case "selected": return !!(r2?.complete && r2.passed);
      case "review": return e.status === "review";
      case "corrections": return openCorr.has(e.id);
      default: return true;
    }
  };
  const E = allE.filter(e => (!f.sub || e.sub_code === f.sub) && (!f.type || tidy(schoolById[e.school_id]?.school_type) === f.type) && (!f.region || tidy(schoolById[e.school_id]?.region) === f.region) && outcomeOk(e));
  const ids = new Set(E.map(e => e.id));

  // ---------- students: each student once (by ESIS, or name and school when there's no ESIS) ----------
  const entryById = Object.fromEntries(allE.map(e => [e.id, e]));
  const seen = new Set(); const st = [];
  students.forEach(s => {
    if (!ids.has(s.entry_id)) return;
    const k = s.esis ? "e:" + String(s.esis).trim() : "n:" + String(s.name_en || "").trim().toLowerCase() + ":" + (entryById[s.entry_id]?.school_id || "");
    if (seen.has(k)) return; seen.add(k); st.push(s);
  });
  const gender = {}, grade = {}, cycle = {}, nat = {};
  st.forEach(s => {
    add(gender, tidy(s.gender));
    add(grade, gradeKey(s.grade) || "Not given");
    const c = cycleOfGrade(gradeNum(s.grade)); add(cycle, c ? CYCLES.find(x => x.n === c).name : "Not given");
    add(nat, tidy(s.nationality));
  });
  const uae = st.filter(s => isUae(s.nationality)).length, natGiven = st.filter(s => String(s.nationality || "").trim()).length;

  // ---------- artworks and schools ----------
  const byRegion = {}, byPw = {}, bySub = {}, byType = {}, schRegion = {}, schType = {};
  E.forEach(e => {
    const sc = schoolById[e.school_id];
    add(byRegion, tidy(sc?.region)); add(byType, tidy(sc?.school_type));
    add(byPw, S.P[e.pathway_code]?.name || e.pathway_code);
    add(bySub, (f.pathway ? "" : (S.P[e.pathway_code]?.code || "") + " · ") + subName(e.pathway_code, e.sub_code));
    if (e.school_id) { (schRegion[tidy(sc?.region)] = schRegion[tidy(sc?.region)] || new Set()).add(e.school_id); (schType[tidy(sc?.school_type)] = schType[tidy(sc?.school_type)] || new Set()).add(e.school_id); }
  });
  const setRows = m => Object.entries(m).map(([label, s]) => ({ label, n: s.size })).sort((a, b) => b.n - a.n);

  // ---------- evaluation progress per pathway (filtered artworks) ----------
  const progress = pwCodes.map(code => {
    const P = S.P[code]; const pe = E.filter(e => e.pathway_code === code);
    const c = (n, fn) => pe.filter(e => { const r = rOf(e.id, n); return r && fn(r); }).length;
    const opens = Object.values(P.rounds).filter(r => r.status === "open").sort((a, b) => a.round_no - b.round_no);
    const roundRow = r => { const cur = pe.filter(e => e.current_round === r.round_no && !["withdrawn", "not_scored"].includes(e.status)); return { no: r.round_no, done: cur.filter(e => rOf(e.id, r.round_no)?.complete).length, total: cur.length, closes_on: r.closes_on || null, daysLeft: r.closes_on ? Math.ceil((Date.parse(r.closes_on + "T23:59:59+04:00") - now) / DAY) : null }; };
    return {
      code, name: P.name, entries: pe.length,
      r1Scored: c(1, r => r.complete), shortlisted: c(1, r => r.complete && r.passed), r2Scored: c(2, r => r.complete), selected: c(2, r => r.complete && r.passed),
      review: pe.filter(e => e.status === "review").length,
      stage: opens.length ? opens.map(r => `Round ${r.round_no}`).join(" and ") + " open" : Object.values(P.rounds).some(r => r.status === "closed") ? "Between rounds" : "Not started",
      rounds: opens.map(roundRow)
    };
  });

  // ---------- scores per day, last 21 days (UAE time), for the pathways in view ----------
  const dayKey = t => new Date(Date.parse(t) + 4 * 36e5).toISOString().slice(0, 10);
  const days = []; for (let i = 20; i >= 0; i--) days.push(new Date(now + 4 * 36e5 - i * DAY).toISOString().slice(0, 10));
  const perDay = Object.fromEntries(days.map(d => [d, 0]));
  const submitted = scores.filter(s => s.status === "submitted");
  submitted.forEach(s => { if (s.submitted_at) { const k = dayKey(s.submitted_at); if (k in perDay) perDay[k]++; } });

  // ---------- people's progress (pathway filter only) ----------
  const inPwEntry = new Set(allE.map(e => e.id));
  const done = new Set(submitted.map(s => `${s.round_id}:${s.entry_id}:${s.evaluator_id}`));
  const tasks = {}; // evaluator id -> Set of round:entry
  assignments.forEach(a => { (tasks[a.evaluator_id] = tasks[a.evaluator_id] || new Set()).add(`${a.round_id}:${a.entry_id}`); });
  const seByS = {}; sesEntries.forEach(x => { (seByS[x.session_id] = seByS[x.session_id] || []).push(x.entry_id); });
  sessions.filter(s => s.status !== "cancelled").forEach(s => (s.evaluator_ids || []).forEach(ev => (seByS[s.id] || []).forEach(en => { (tasks[ev] = tasks[ev] || new Set()).add(`${s.round_id}:${en}`); })));
  const evRows = evaluators.filter(v => v.active !== false || tasks[v.id]?.size).map(v => {
    const list = [...(tasks[v.id] || [])].filter(k => inPwEntry.has(k.split(":")[1]));
    const completed = list.filter(k => done.has(`${k}:${v.id}`)).length;
    const sentBack = corrections.filter(c => c.requested_by_id && c.requested_by_id === v.account_id && inPwEntry.has(c.entry_id)).length;
    const last = submitted.filter(s => s.evaluator_id === v.id).reduce((m, s) => (s.submitted_at > m ? s.submitted_at : m), "");
    return { name: v.name, assigned: list.length, completed, remaining: list.length - completed, sentBack, rate: pct(completed, list.length), last: last || null, login: !!v.account_id };
  }).filter(r => r.assigned || r.login).sort((a, b) => b.assigned - a.assigned || b.completed - a.completed || a.name.localeCompare(b.name));

  const acc = accounts.filter(a => a.active !== false);
  const coordRows = acc.filter(a => a.role === "coordinator").map(a => {
    const mine = allE.filter(e => e.coordinator_id === a.id);
    const scored = mine.filter(e => rOf(e.id, e.current_round)?.complete).length;
    const ses = sessions.filter(s => s.coordinator_id === a.id && s.status !== "cancelled");
    const cs = corrections.filter(c => c.coordinator_id === a.id && inPwEntry.has(c.entry_id));
    return { name: a.display_name, artworks: mine.length, scored, schools: new Set(mine.map(e => e.school_id)).size, sessions: ses.length, sessionsDone: ses.filter(s => s.status === "done").length, corrOpen: cs.filter(c => c.status === "open").length, corrDone: cs.filter(c => c.status !== "open").length, rate: pct(scored, mine.length) };
  }).filter(r => r.artworks || r.sessions || r.corrOpen).sort((a, b) => b.artworks - a.artworks);

  const mgmtRows = acc.filter(a => a.role === "management").map(a => {
    const mine = reviews.filter(r => r.manager_id === a.id && inPwEntry.has(r.entry_id));
    const decided = mine.filter(r => r.status !== "open").length; const open = mine.filter(r => r.status === "open");
    return { name: a.display_name, assigned: mine.length, completed: decided, remaining: open.length, overdue: open.filter(r => Date.parse(r.due_at) < now).length, rate: pct(decided, mine.length) };
  }).sort((a, b) => b.assigned - a.assigned);

  const proofIn = proof.filter(p => inPwEntry.has(p.entry_id));
  const proofRows = acc.filter(a => a.role === "proofreader").map(a => {
    const mine = proofIn.filter(p => p.proofreader_id === a.id);
    const comp = mine.filter(p => ["to_review", "confirmed"].includes(p.status)).length;
    return { name: a.display_name, assigned: mine.length, completed: comp, remaining: mine.filter(p => ["to_proofread", "with_coordinator"].includes(p.status)).length, sentBack: mine.filter(p => p.status === "with_coordinator").length, rate: pct(comp, mine.length) };
  }).filter(r => r.assigned).sort((a, b) => b.assigned - a.assigned);
  const reviewerRows = acc.filter(a => a.role === "reviewer").map(a => {
    const mine = proofIn.filter(p => p.reviewer_id === a.id);
    const comp = mine.filter(p => p.status === "confirmed").length;
    return { name: a.display_name, assigned: mine.length, completed: comp, remaining: mine.filter(p => p.status === "to_review").length, rate: pct(comp, mine.length) };
  }).filter(r => r.assigned).sort((a, b) => b.assigned - a.assigned);

  // ---------- filter options ----------
  const optE = allE;
  const uniq = arr => [...new Set(arr)].sort((a, b) => a.localeCompare(b));
  const subOpts = []; pwCodes.forEach(code => S.P[code].subs.forEach(s => { if (optE.some(e => e.pathway_code === code && e.sub_code === s.code)) subOpts.push({ code: s.code, name: (f.pathway ? "" : code + " · ") + s.name }); }));

  return {
    program: program ? program.name : null,
    filters: f,
    options: {
      pathways: codes.map(c => ({ code: c, name: S.P[c].name })),
      subs: subOpts,
      types: uniq(optE.map(e => tidy(schoolById[e.school_id]?.school_type))),
      regions: uniq(optE.map(e => tidy(schoolById[e.school_id]?.region))),
      outcomes: Object.entries(OUTCOMES).map(([code, name]) => ({ code, name }))
    },
    tiles: {
      artworks: E.length, schools: new Set(E.map(e => e.school_id).filter(Boolean)).size, students: st.length, uae, nonUae: natGiven - uae, noNationality: st.length - natGiven,
      shortlisted: E.filter(e => rOf(e.id, 1)?.complete && rOf(e.id, 1).passed).length, selected: E.filter(e => rOf(e.id, 2)?.complete && rOf(e.id, 2).passed).length,
      people: evRows.length + coordRows.length + mgmtRows.length + proofRows.length + reviewerRows.length
    },
    progress,
    daily: days.map(d => ({ day: d, n: perDay[d] })),
    charts: {
      gender: rows(gender), grade: Object.entries(grade).map(([label, n]) => ({ label, n })).sort((a, b) => gradeSort(a.label, b.label)),
      cycle: Object.entries(cycle).map(([label, n]) => ({ label, n })).sort((a, b) => a.label.localeCompare(b.label)),
      region: rows(byRegion), pathway: rows(byPw), sub: rows(bySub), type: rows(byType), schoolsRegion: setRows(schRegion), schoolsType: setRows(schType)
    },
    nationalities: rows(nat).map(r => ({ ...r, pct: pct(r.n, st.length) })),
    people: { evaluators: evRows, coordinators: coordRows, management: mgmtRows, proofreaders: proofRows, reviewers: reviewerRows },
    at: new Date().toISOString()
  };
});
