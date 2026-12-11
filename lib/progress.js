import { db, q, allPar, inChunks } from "@/lib/db";

// Scoring work in a set of rounds: every score that is expected (an evaluator's online assignment, or an artwork in a
// session the evaluator is on) and which of them are submitted. Used by the dashboards.
// Returns { tasks: [{ round_id, entry_id, evaluator_id, session_id }], done: Set("round:entry:evaluator"), submitted: [score] }
export async function scoringWork(roundIds) {
  if (!roundIds.length) return { tasks: [], done: new Set(), submitted: [], sessions: [] };
  const [asg, sessions, scores] = await Promise.all([
    allPar("nae_assignments", "round_id, entry_id, evaluator_id", { filter: x => x.in("round_id", roundIds) }),
    q(db().from("nae_sessions").select("id, round_id, title, session_date, start_time, end_time, time_text, venue, status, coordinator_id, evaluator_ids, self_ids").in("round_id", roundIds).neq("status", "cancelled")),
    allPar("nae_scores", "round_id, entry_id, evaluator_id, status, submitted_at, session_id", { filter: x => x.in("round_id", roundIds).eq("status", "submitted") })
  ]);
  const se = sessions.length ? await inChunks(sessions.map(s => s.id), part => q(db().from("nae_session_entries").select("session_id, entry_id").in("session_id", part))) : [];
  const bySession = {}; se.forEach(x => { (bySession[x.session_id] = bySession[x.session_id] || []).push(x.entry_id); });
  const seen = new Set(); const tasks = [];
  const push = (round_id, entry_id, evaluator_id, session_id = null) => { const k = `${round_id}:${entry_id}:${evaluator_id}`; if (seen.has(k)) return; seen.add(k); tasks.push({ round_id, entry_id, evaluator_id, session_id }); };
  asg.forEach(a => push(a.round_id, a.entry_id, a.evaluator_id));
  sessions.forEach(s => (s.evaluator_ids || []).forEach(ev => (bySession[s.id] || []).forEach(en => push(s.round_id, en, ev, s.id))));
  const done = new Set(scores.map(s => `${s.round_id}:${s.entry_id}:${s.evaluator_id}`));
  sessions.forEach(s => { s.entries = bySession[s.id] || []; });
  return { tasks, done, submitted: scores, sessions };
}

// UAE calendar day of a timestamp, and today / n days ago
export const uaeDay = t => new Date(Date.parse(t) + 4 * 36e5).toISOString().slice(0, 10);
export const uaeToday = (back = 0) => new Date(Date.now() + 4 * 36e5 - back * 864e5).toISOString().slice(0, 10);

// Pace of a round: scores still to submit, the average per day over the last 3 days, and whether that finishes by
// the closing date. state: done | ok | behind | late | idle (nothing submitted lately) | none (no work yet)
export function pace({ expected, submitted, recent3, closes_on }) {
  const left = Math.max(0, expected - submitted);
  if (!expected) return { state: "none", left };
  if (!left) return { state: "done", left };
  const perDay = recent3 / 3;
  const daysLeft = closes_on ? Math.ceil((Date.parse(closes_on + "T23:59:59+04:00") - Date.now()) / 864e5) : null;
  const need = daysLeft && daysLeft > 0 ? Math.ceil(left / daysLeft) : null;
  if (daysLeft != null && daysLeft < 0) return { state: "late", left, daysLeft, perDay, need };
  if (!perDay) return { state: "idle", left, daysLeft, perDay, need };
  const finishIn = Math.ceil(left / perDay);
  return { state: daysLeft == null || finishIn <= daysLeft ? "ok" : "behind", left, daysLeft, perDay: Math.round(perDay * 10) / 10, need, finishIn };
}
