"use client";
import { useApi, useMeta, PageHead, Kpis, Card, Table, Btn, Badge, Prog, Two, Loading, when, dshort, dueTxt, fmt, Empty } from "@/components/ui";
import { isOverdue, overdueText, timeText } from "@/lib/sessiontime";
import { Suspense } from "react";
import Analytics from "@/components/Analytics";
import EvaluatorDashboard from "@/components/EvaluatorDashboard";

const hello = n => { const h = +new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" }); return `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, ${String(n || "").split(" ")[0]}`; };
const today = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dubai" });

function Todo({ items }) {
  if (!items.length) return <Card title="Needs your attention"><p className="muted">Nothing is waiting on you.</p></Card>;
  return <Card title="Needs your attention"><div className="x-todo">{items.map(([t, s, b], i) => <div className="it" key={i}><div className="tx"><b>{t}</b><span>{s}</span></div>{b}</div>)}</div></Card>;
}
function Bars({ title, rows }) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return <Card title={title}><div className="stack s8">{rows.sort((a, b) => b.n - a.n).slice(0, 8).map(r => <div key={r.label} className="row nowrap" style={{ gap: 12 }}><span className="small" style={{ width: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span><Prog pct={r.n / max * 100} label={fmt(r.n)} /></div>)}</div></Card>;
}

const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
// The evaluation pipeline in one strip: how far the artworks have got, today's scoring
function Pipeline({ x }) {
  const p = x.pipeline; if (!p) return null;
  const st = (lb, v, sb, bar, cls = "") => <div className={`st ${cls}`}><span className="lb">{lb}</span><b>{fmt(v)}</b><span className="sb">{sb}</span>{bar != null && <span className="bar"><i style={{ width: `${Math.min(100, bar)}%` }} /></span>}</div>;
  return <div className="db-pipe">
    {st("Artworks", p.artworks, `${fmt(x.schools)} schools · ${fmt(x.students)} students`)}
    {st("Round 1 scored", p.r1Scored, `${pc(p.r1Scored, p.artworks)}% of artworks`, pc(p.r1Scored, p.artworks))}
    {st("Shortlisted", p.shortlisted, p.r1Scored ? `${pc(p.shortlisted, p.r1Scored)}% of those scored` : "passed Round 1")}
    {st("Round 2 scored", p.r2Scored, p.shortlisted ? `of ${fmt(p.shortlisted)} shortlisted` : "after Round 1", pc(p.r2Scored, p.shortlisted))}
    {st("Selected", p.selected, p.r2Scored ? `${pc(p.selected, p.r2Scored)}% of those scored` : "passed Round 2")}
    {st("In review", p.inReview, `${x.reviews.overdue} overdue`, null, p.inReview ? "warn" : "")}
    {st("Scores today", p.scoresToday, `${fmt(p.scoresYesterday)} yesterday`, null, "hl")}
  </div>;
}
const PACE = {
  done: ["ok", () => "All scores in"], ok: ["ok", w => `On track · ${w.pace.perDay}/day`], behind: ["warn", w => `Behind · needs ${w.pace.need}/day`],
  late: ["bad", () => "Past closing date"], idle: ["warn", () => "No scores in 3 days"], none: ["idle", () => "Nothing assigned"]
};
const left = d => (d == null ? "" : d < 0 ? `${-d} day${d === -1 ? "" : "s"} late` : d === 0 ? "closes today" : `${d} day${d === 1 ? "" : "s"} left`);
const daysTo = d => (d ? Math.ceil((Date.parse(d + "T23:59:59+04:00") - Date.now()) / 864e5) : null);
function PathwayCards({ pathways }) {
  return <div className="db-pws">{pathways.map(p => {
    const ws = p.works || [];
    const sum = ws.reduce((a, w) => ({ e: a.e + w.expected, s: a.s + w.submitted, t: a.t + w.today }), { e: 0, s: 0, t: 0 });
    const evs = Math.max(0, ...ws.map(w => w.evaluators));
    return <a key={p.code} className="db-pw" href={`/entries?pathway=${p.code}`}>
      <div className="hd"><div className="stack s4"><b>{p.name}</b><span>{ws.length ? ws.map(w => `Round ${w.round}`).join(" and ") + " open" : p.roundStatus === "between" ? "Between rounds" : "No round open yet"}</span></div>
        {!ws.length && <span className="db-pace idle">Not scoring</span>}</div>
      {ws.length ? <>
        <div className="big"><b>{pc(sum.s, sum.e)}%</b><span>{fmt(sum.s)} of {fmt(sum.e)} scores in</span></div>
        <div className="stack s8">{ws.map(w => { const [tone, txt] = PACE[w.pace.state]; return <div key={w.round} className="stack s4">
          <div className="row nowrap" style={{ justifyContent: "space-between", gap: 8 }}><b className="small">Round {w.round}</b><span className={`db-pace ${tone}`}>{txt(w)}</span></div>
          <Prog pct={pc(w.submitted, w.expected)} tone={tone === "bad" ? "bad" : tone === "warn" ? "warn" : ""} label={`${fmt(w.submitted)}/${fmt(w.expected)}`} />
          {w.closes_on && <span className="small faint">Closes {dshort(w.closes_on)} · {left(daysTo(w.closes_on))}</span>}</div>; })}</div>
        <div className="nums"><div><b>{fmt(p.entries)}</b><span>artworks</span></div><div><b>{fmt(sum.t)}</b><span>scores today</span></div><div><b>{fmt(evs)}</b><span>evaluators</span></div></div>
      </> : <div className="nums"><div><b>{fmt(p.entries)}</b><span>artworks</span></div></div>}
    </a>;
  })}</div>;
}
function Today({ x, title = "Today" }) {
  const all = x.today || []; const list = all.slice(0, 6);
  return <Card title={title} right={<Btn sm v="ghost" href="/sessions">Evaluations</Btn>}>
    <div className="db-day"><div><b>{fmt(x.pipeline?.scoresToday || 0)}</b><span>scores submitted</span></div><div><b>{fmt(x.activeToday || 0)}</b><span>evaluators scoring{x.withWork ? ` of ${x.withWork}` : ""}</span></div><div><b>{fmt(all.filter(s => s.status === "live").length)}</b><span>sessions live</span></div></div>
    {list.length ? <div className="db-list">{list.map(s => <div className="it" key={s.id}>
      <div className="tx"><b>{s.title}</b><span>{s.status === "live" ? "Live" : isOverdue(s) ? overdueText(s) : dshort(s.session_date)} · {timeText(s.start_time, s.end_time) || s.time_text || ""}{s.venue ? ` · ${s.venue}` : ""} · {s.artworks} artworks · {s.evaluators.length} evaluators</span></div>
      <div className="pg"><Prog pct={pc(s.submitted, s.expected)} tone={isOverdue(s) ? "warn" : ""} label={`${s.submitted}/${s.expected}`} /></div>
      <Btn sm v={s.status === "live" ? "primary" : "secondary"} href={`/sessions/${s.id}`}>Open</Btn></div>)}
      {all.length > list.length && <a className="small link" href="/sessions">{all.length - list.length} more session{all.length - list.length === 1 ? "" : "s"} live or due today</a>}</div> : <p className="muted" style={{ margin: 0 }}>No sessions today.</p>}
  </Card>;
}
function Behind({ x }) {
  if (!x.behind) return null;
  return <Card title="Evaluators with the most left" sub="Open rounds, online and in sessions" right={<Btn sm v="ghost" href="/analytics">Everyone</Btn>}>
    {x.behind.length ? <div className="db-list">{x.behind.map(b => <div className="it" key={b.name}>
      <div className="tx"><b>{b.name}</b><span>{b.last ? `Last score ${when(b.last)}` : "No scores yet"}</span></div>
      {b.idle && <Badge tone="warn">Quiet for 3 days</Badge>}
      <div className="pg"><Prog pct={pc(b.total - b.left, b.total)} label={`${b.left} left`} /></div></div>)}</div> : <p className="muted" style={{ margin: 0 }}>Every evaluator is up to date.</p>}
  </Card>;
}

// Results so far, for every account: Shortlisted (passed Round 1), Selected in participation pathways, competition winners
const outcomeItems = (o, all = "") => !o ? [] : [
  [`${all}Shortlisted`, fmt(o.shortlisted), "passed Round 1", "brand"],
  ...(o.participation ? [[`${all}Selected`, fmt(o.selectedParticipation), "participation", "ok"]] : []),
  ...(o.competition ? [[`${all}Winners`, fmt(o.winners), `competition · ${fmt(o.firsts)} first${o.ties ? ` · ${o.ties} tied` : ""}`, o.ties ? "warn" : "ok"]] : [])
];

export default function Dashboard() {
  const d = useApi("/api/dashboard", [], { live: true }); const meta = useMeta(); const me = meta?.data?.me;
  if (!d.data) return <Loading error={d.error} />;
  const x = d.data; const role = x.role;
  const lg = x.logistics;
  if (role === "admin") {
    const a = x.attention; const un = Object.entries(a.unallocated || {});
    const todo = [
      ...meta?.data?.pathways?.filter(p => p.entries && p.check.some(c => !c.ok && c.key === "rubrics")).map(p => [`${p.name}: rubrics missing`, p.check.find(c => c.key === "rubrics").text + " have a published rubric", <Btn key="r" sm href="/rubrics">Rubrics</Btn>]) || [],
      ...(x.lateRounds || []).map(r => [`${r.pathway} Round ${r.round_no} is past its closing date`, `It was planned to close on ${r.closes_on}. Close it when scoring is finished.`, <Btn key={"lr" + r.id} sm href="/rounds">Rounds</Btn>]),
      ...(x.reviews.overdue ? [[`${x.reviews.overdue} reviews overdue`, `${x.reviews.open} open in total`, <Btn key="v" sm href="/reviews">View</Btn>]] : []),
      ...(x.corrections?.open ? [[`${x.corrections.open} correction${x.corrections.open === 1 ? "" : "s"} with coordinators`, `${x.corrections.late ? `${x.corrections.late} waiting 3 days or more. ` : ""}Coordinators get the right file or details from the schools`, <Btn key="cr" sm href="/corrections">Corrections</Btn>]] : []),
      ...un.map(([p, n]) => [`${n} ${p} artworks not allocated`, "Distribute them so coordinators can follow up with schools", <Btn key="al" sm href={`/allocation?pathway=${p}`}>Distribute</Btn>]),
      ...(a.unmatched ? [[`${a.unmatched} Drive folders not matched`, "Link them to artworks or ignore them", <Btn key="u" sm href="/files">Open</Btn>]] : []),
      ...(a.nofiles ? [[`${a.nofiles} artwork${a.nofiles === 1 ? " has" : "s have"} no files`, meta?.data?.drive?.mock ? "Test mode: files are counted when each artwork is first opened" : "Their folders are empty or missing. Clears when schools upload", <Btn key="n" sm href="/entries?nofiles=1">Open</Btn>]] : []),
      ...(lg?.unbatched ? [[`${lg.unbatched} physical artwork${lg.unbatched === 1 ? " needs" : "s need"} a collection`, "Group them by school for the Logistics team", <Btn key="c" sm href="/logistics">Open</Btn>]] : [])
    ];
    return <div className="db">
      <PageHead title={hello(me?.name)} sub={today()} actions={<><Btn href="/analytics">Analytics</Btn><Btn v="primary" href="/entries">Find an artwork</Btn></>} />
      <Pipeline x={x} />
      <div className="db-2"><Today x={x} /><Todo items={todo} /></div>
      <div className="stack s8"><h2 className="db-h">Progress by pathway</h2><PathwayCards pathways={x.pathways} /></div>
      <div className="db-2"><Behind x={x} />
        <Card title="Recent activity" right={<Btn sm v="ghost" href="/audit">Audit log</Btn>}>{x.activity?.length ? <div className="db-list">{x.activity.map(h => <div className="it" key={h.id}><div className="tx"><b>{h.action}</b><span>{h.actor_name || "System"}{h.entry_code ? ` · ${h.entry_code}` : ""}</span></div><span className="small faint" style={{ whiteSpace: "nowrap" }}>{when(h.at)}</span></div>)}</div> : <p className="muted" style={{ margin: 0 }}>Nothing yet.</p>}</Card>
      </div>
    </div>;
  }
  if (role === "coordinator") {
    const m = x.mine; const st = m.status; const sum = k => Object.entries(st).filter(([s]) => s.endsWith(":" + k)).reduce((a, [, n]) => a + n, 0);
    const mySessions = x.sessions.filter(s => s.mine && s.status !== "done");
    return <>
      <PageHead title={hello(me?.name)} sub={today()} actions={<><Btn href="/entries?mine=1">My artworks</Btn><Btn v="primary" href="/sessions">Evaluations</Btn></>} />
      <Kpis items={[["My artworks", m.entries, `${m.schools} schools`], ["To score", sum("to_score") + sum("in_progress"), "in open rounds", "brand"], ["Needs review", sum("review"), "with management", sum("review") ? "warn" : ""], ["My shortlisted", Object.entries(st).filter(([k]) => k.startsWith("2:")).reduce((a, [, n]) => a + n, 0), "so far", "ok"], ["My selected", m.r2passed || 0, "passed Round 2", "ok"], ...outcomeItems(x.outcomes, "All ")]} dense />
      <div className="x-side">
        {(lg?.toMe || lg?.withMe) ? <Card title="Artworks in your session room" right={<Btn sm v="primary" href="/pull-list">Session board</Btn>}><p className="muted">{lg.toMe + lg.withMe} artwork{lg.toMe + lg.withMe === 1 ? " is" : "s are"} in the room. Hand each batch back on the board when it's scored, and Logistics brings the next.</p></Card> : null}
        <Card title="My evaluations" right={<Btn sm v="ghost" href="/sessions">All evaluations</Btn>}>{mySessions.length ? <div className="x-todo">{mySessions.map(s => <div className="it" key={s.id}><div className="tx"><b>{s.title}</b><span>{dshort(s.session_date)} {timeText(s.start_time, s.end_time) || s.time_text || ""} · {s.venue || ""} · {s.count} artworks{isOverdue(s) ? ` · ${overdueText(s)}` : ""}</span></div><Btn sm v={s.status === "live" ? "primary" : "secondary"} href={`/sessions/${s.id}`}>{s.status === "live" ? "Continue" : "Open"}</Btn></div>)}</div> : <p className="muted">No sessions planned. Physical Round 2 artworks are scored in sessions you create.</p>}</Card>
        {x.corrections?.open > 0 && <Card title={`Corrections: ${x.corrections.open} waiting on the school${x.corrections.late ? ` · ${x.corrections.late} for 3 days or more` : ""}`} sub="Get the right file or details from the school, log each contact, and send each artwork back." right={<Btn sm v="primary" href="/corrections">Open corrections</Btn>}><div className="x-todo">{x.corrections.list.map(c => <div className="it" key={c.id}><div className="tx"><b>{c.code} · {c.title || ""}</b><span>“{c.note}”</span></div><Btn sm href={`/corrections?id=${c.id}`}>Open</Btn></div>)}</div></Card>}
        <Card title="Follow up with schools">{m.nofiles.length || lg?.mineMissing?.length || m.collections.length ? <div className="x-todo">
          {lg?.mineMissing?.map(c => <div className="it" key={c}><div className="tx"><b>{c} missing at collection</b><span>Ask the school to check</span></div><Btn sm href={`/entries/${c}`}>Open</Btn></div>)}
          {m.collections.map(c => <div className="it" key={c.id}><div className="tx"><b>Collection {c.code} · {dshort(c.scheduled_on)}</b><span>{c.school} · {c.count} artworks</span></div><Btn sm href="/collections">Open</Btn></div>)}
          {m.nofiles.map(e => <div className="it" key={e.code}><div className="tx"><b>{e.code} has no files</b><span>{e.school?.name}</span></div><Btn sm href={`/entries/${e.code}`}>Open</Btn></div>)}</div> : <p className="muted">Nothing to follow up.</p>}</Card>
      </div>
      <div className="stack s8"><h2 className="db-h">Progress by pathway</h2><PathwayCards pathways={x.pathways} /></div>
    </>;
  }
  if (role === "storage") {
    const b = lg.by || {}; const n = k => b[k] || 0;
    const todo = [
      ...(n("requested") + n("picked") ? [[`${n("requested") + n("picked")} artwork${n("requested") + n("picked") === 1 ? "" : "s"} waiting for ${lg.pullSessions} session${lg.pullSessions === 1 ? "" : "s"}`, "Bring them into the room in batches from the session board", <Btn key="p" sm v="primary" href="/pull-list">Session boards</Btn>]] : []),
      ...(n("returning") ? [[`${n("returning")} handed back from sessions`, "Put them back on the shelves", <Btn key="r" sm href="/pull-list">Session boards</Btn>]] : []),
      ...(lg.unbatched ? [[`${lg.unbatched} artwork${lg.unbatched === 1 ? "" : "s"} not in a collection`, "Group them by school, ready for each school's delivery", <Btn key="c" sm href="/logistics">Schedule</Btn>]] : []),
      ...(lg.to_collect - lg.unbatched > 0 ? [[`${lg.to_collect - lg.unbatched} artworks in scheduled collections`, "Check them in as they arrive", <Btn key="cc" sm href="/collections">Collections</Btn>]] : []),
      ...(lg.received ? [[`${lg.received} artwork${lg.received === 1 ? "" : "s"} to store`, "Received at the office: choose their room, shelf and row", <Btn key="ts" sm v="primary" href="/collections?view=store">To store</Btn>]] : []),

      ...(lg.missing + lg.damaged ? [[`${lg.missing} missing · ${lg.damaged} damaged`, "Decide what happens to each", <Btn key="x" sm href="/logistics?tab=exceptions">Exceptions</Btn>]] : [])
    ];
    return <>
      <PageHead title={hello(me?.name)} sub={today()} actions={<><Btn href="/collections">Collections</Btn><Btn v="primary" href="/pull-list">Session boards</Btn></>} />
      <Kpis items={[["Physical artworks", lg.total, "Round 2"], ["Waiting for sessions", n("requested") + n("picked"), `${lg.pullSessions} session${lg.pullSessions === 1 ? "" : "s"}`, n("requested") + n("picked") ? "brand" : ""], ["In session rooms", n("handed_over") + n("coordinator"), `${n("returning")} handed back`], ["In storage", lg.storage, `${lg.to_collect} still to be delivered`, "ok"], ["Exceptions", lg.missing + lg.damaged, `${lg.missing} missing · ${lg.damaged} damaged`, lg.missing + lg.damaged ? "warn" : "ok"], ...outcomeItems(x.outcomes)]} dense />
      <div className="x-side">
        <Todo items={todo} />
        <Card title="Upcoming sessions" sub="Each one has a pull list">{x.sessions.filter(s => s.status !== "done").length ? <div className="x-todo">{x.sessions.filter(s => s.status !== "done").map(s => <div className="it" key={s.id}><div className="tx"><b>{s.title}</b><span>{dshort(s.session_date)} · {s.venue || ""} · {s.count} artworks</span></div><Btn sm href={`/pull-list?session=${s.id}`}>Board</Btn></div>)}</div> : <p className="muted">No sessions planned.</p>}</Card>
      </div>
      <Bars title="Shelves" rows={Object.entries(lg.shelves).map(([label, n]) => ({ label, n }))} />
    </>;
  }
  if (role === "management") {
    const m = x.mine;
    return <div className="db">
      <PageHead title={hello(me?.name)} sub={today()} actions={<><Btn href="/analytics">Analytics</Btn><Btn v="primary" href="/reviews">Management Review</Btn></>} />
      <Pipeline x={x} />
      <div className="db-2">
        <Card title={`Waiting for your decision${m.open.length ? ` · ${m.open.length}` : ""}`} sub={`${m.decided} decided so far · ${m.overridden} overridden`} flush>{m.open.length ? <Table cols={["Artwork", "Reason", { h: "Due", cls: "r" }]} rows={m.open.map(r => { const [t, tone] = dueTxt(r.due_at); return [<Two key="a" a={<span className="code">{r.entry?.code}</span>} b={r.entry?.title_en} />, r.reason, <Badge key="c" tone={tone}>{t}</Badge>]; })} onRow={i => location.assign(`/reviews?id=${m.open[i].id}`)} /> : <div style={{ padding: 20 }}><Empty title="No reviews waiting">Flagged artworks assigned to you appear here.</Empty></div>}</Card>
        <Today x={x} />
      </div>
      <div className="stack s8"><h2 className="db-h">Progress by pathway</h2><PathwayCards pathways={x.pathways} /></div>
      <Behind x={x} />
    </div>;
  }
  if (role === "evaluator") return <EvaluatorDashboard d={x} me={me} />;
  // HQ (higher management): the evaluation at a glance, then the analytics
  return <div className="db">
    <PageHead title={hello(me?.name)} sub={`${today()} · NAE 2026 at a glance`} actions={<><Btn href="/reports">Reports</Btn><Btn v="primary" href="/final-results">Final results</Btn></>} />
    <Pipeline x={x} />
    <div className="stack s8"><h2 className="db-h">Progress by pathway</h2><PathwayCards pathways={x.pathways} /></div>
    <div className="stack s8"><h2 className="db-h">Analytics</h2><Suspense fallback={<Loading />}><Analytics embedded /></Suspense></div>
  </div>;
}
