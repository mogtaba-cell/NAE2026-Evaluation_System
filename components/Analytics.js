"use client";
// Analytics: one page of live numbers that every chart and tile follows the filters of (pathway, subpathway, school
// type, region, outcome). Layout follows the Frontliners analytics dashboard: filters, headline tiles, simple bar
// lists with a table view, a nationalities table and each person's progress. Refreshes itself every minute.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApi, Card, Table, Prog, Loading, Badge, Btn, Seg, fmt, when, dshort } from "@/components/ui";
import { ChartCard, HBars, DayLine } from "@/components/Charts";

const KEYS = ["pathway", "sub", "type", "region", "outcome"];
const p1 = n => `${Math.round(n * 10) / 10}%`;
const share = (n, t) => (t ? p1((n / t) * 100) : "0%");

function Tile({ label, value, sub, tone }) {
  return <div className={`an-tile${tone ? " " + tone : ""}`}><span className="lb">{label}</span><b>{value}</b>{sub && <span className="sb">{sub}</span>}</div>;
}
function Section({ title, sub, children }) {
  return <section className="an-sec"><div className="an-sh"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{children}</section>;
}
// a bar list card with a table view; shares are of the total shown
function Bars({ title, sub, rows, unit, top = 12 }) {
  const tot = rows.reduce((a, r) => a + r.n, 0);
  const shown = rows.slice(0, top);
  return <ChartCard title={title} sub={sub || (rows.length > top ? `Top ${top} of ${rows.length}` : null)}
    table={{ cols: [title.split(" by ")[1]?.replace(/^./, c => c.toUpperCase()) || "", unit, "Share"], rows: rows.map(r => [r.label, fmt(r.n), share(r.n, tot)]) }}>
    <HBars rows={shown} sub={r => share(r.n, tot)} empty="Nothing in this view." />
  </ChartCard>;
}
function Split({ uae, nonUae, none }) {
  const t = uae + nonUae;
  return <Card title="Students: UAE and non-UAE" sub={none ? `${fmt(none)} student${none === 1 ? " has" : "s have"} no nationality given` : "Each student counted once"}>
    {t ? <>
      <div className="an-split" role="img" aria-label={`UAE ${share(uae, t)}, non-UAE ${share(nonUae, t)}`}><i style={{ width: `${(uae / t) * 100}%` }} /><i className="b" style={{ width: `${(nonUae / t) * 100}%` }} /></div>
      <div className="an-legend"><span><i />UAE<b>{fmt(uae)} · {share(uae, t)}</b></span><span><i className="b" />Non-UAE<b>{fmt(nonUae)} · {share(nonUae, t)}</b></span></div>
    </> : <p className="muted">No nationality data in this view.</p>}
  </Card>;
}

const PEOPLE = {
  evaluators: { title: "Evaluators", sub: "Artworks to score: their online assignments plus the artworks in the sessions they're on", sent: "Sent for correction" },
  coordinators: { title: "Coordinators", sub: "Artworks allocated to them, scored in their current round, sessions and corrections" },
  management: { title: "Management", sub: "Flagged artworks assigned to them for a decision" },
  proofreaders: { title: "Proofreaders", sub: "Selected artworks to proofread", sent: "With the coordinator" },
  reviewers: { title: "Final reviewers", sub: "Proofread artworks to confirm" }
};
function PeopleTable({ kind, rows }) {
  const c = PEOPLE[kind];
  if (kind === "coordinators") return <Table minw={760} empty="No coordinators with artworks yet." cols={["Coordinator", { h: "Artworks", cls: "r" }, { h: "Schools", cls: "r" }, { h: "Scored", cls: "r" }, { h: "Sessions done", cls: "r" }, { h: "Corrections open", cls: "r" }, { h: "Progress", cls: "r" }]}
    rows={rows.map(r => [<b key="n">{r.name}</b>, <span key="a" className="num">{fmt(r.artworks)}</span>, <span key="s" className="num">{fmt(r.schools)}</span>, <span key="c" className="num">{fmt(r.scored)}</span>, <span key="d" className="num">{r.sessionsDone}/{r.sessions}</span>, <span key="o" className="num">{r.corrOpen ? <Badge tone={r.corrOpen ? "warn" : ""}>{r.corrOpen}</Badge> : 0}</span>, <Prog key="p" pct={r.rate} label={p1(r.rate)} />])} />;
  return <Table minw={760} empty={`No ${c.title.toLowerCase()} with work yet.`}
    cols={[c.title.replace(/s$/, ""), { h: "Assigned", cls: "r" }, { h: "Completed", cls: "r" }, { h: "Remaining", cls: "r" }, ...(c.sent ? [{ h: c.sent, cls: "r" }] : []), ...(kind === "management" ? [{ h: "Overdue", cls: "r" }] : []), { h: "Completion", cls: "r" }, ...(kind === "evaluators" ? [{ h: "Last score", cls: "r" }] : [])]}
    rows={rows.map(r => [<span key="n"><b>{r.name}</b>{kind === "evaluators" && !r.login ? <span className="small faint"> · no login</span> : null}</span>, <span key="a" className="num">{fmt(r.assigned)}</span>, <span key="c" className="num">{fmt(r.completed)}</span>, <span key="r" className="num">{fmt(r.remaining)}</span>,
      ...(c.sent ? [<span key="s" className="num">{fmt(r.sentBack)}</span>] : []), ...(kind === "management" ? [<span key="o" className="num">{r.overdue ? <Badge tone="bad">{r.overdue}</Badge> : 0}</span>] : []),
      <Prog key="p" pct={r.rate} tone={r.assigned && r.rate >= 100 ? "ok" : ""} label={r.assigned ? p1(r.rate) : "–"} />, ...(kind === "evaluators" ? [<span key="l" className="small faint">{r.last ? when(r.last) : "–"}</span>] : [])])} />;
}

export default function Analytics({ embedded }) {
  const router = useRouter(); const params = useSearchParams();
  const [f, setF] = useState(() => Object.fromEntries(KEYS.map(k => [k, params.get(k) || ""])));
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  useEffect(() => { if (!embedded) router.replace(qs ? `?${qs}` : "?", { scroll: false }); }, [qs]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = useApi(`/api/analytics${qs ? `?${qs}` : ""}`, [qs], { live: 60000 });
  const [who, setWho] = useState("evaluators");
  // keep showing the last numbers while a new filter loads
  const [last, setLast] = useState(null);
  useEffect(() => { if (d.data) setLast(d.data); }, [d.data]);
  const x = d.data || last;
  const set = (k, v) => setF(o => ({ ...o, [k]: v, ...(k === "pathway" ? { sub: "" } : {}) }));
  const active = useMemo(() => !x ? [] : KEYS.filter(k => f[k]).map(k => {
    const list = { pathway: x.options.pathways, sub: x.options.subs, outcome: x.options.outcomes }[k];
    return list ? (list.find(o => o.code === f[k])?.name || f[k]) : f[k];
  }), [x, f]);
  if (!x) return <Loading error={d.error} />;
  const t = x.tiles;
  const peopleKinds = Object.keys(PEOPLE).filter(k => x.people[k].length || k === "evaluators");
  const sel = (k, label, all, opts) => <label className="an-f"><span>{label}</span><select className="input" value={f[k]} onChange={e => set(k, e.target.value)}><option value="">{all}</option>{opts.map(o => <option key={o.code ?? o} value={o.code ?? o}>{o.name ?? o}</option>)}</select></label>;

  return <div className="an" style={{ opacity: d.loading ? 0.7 : 1, transition: "opacity .15s" }}>
    <Card title="Filters" sub={active.length ? `Showing: ${active.join(" · ")}` : "Showing everything in " + (x.program || "this program")} className="an-filters"
      right={<div className="row nowrap no-print" style={{ gap: 8 }}><span className="an-live" title={`Updated ${when(x.at)}`}><i />Live</span>{active.length > 0 && <Btn sm v="ghost" onClick={() => setF(Object.fromEntries(KEYS.map(k => [k, ""])))}>Clear</Btn>}{!embedded && <Btn sm onClick={() => window.print()}>Print or save as PDF</Btn>}</div>}>
      <div className="an-fgrid no-print">
        {sel("pathway", "Pathway", "All pathways", x.options.pathways)}
        {sel("sub", "Subpathway", "All subpathways", x.options.subs)}
        {sel("type", "School type", "All school types", x.options.types)}
        {sel("region", "Region", "All regions", x.options.regions)}
        {sel("outcome", "Artwork outcome", "All artworks", x.options.outcomes)}
      </div>
    </Card>

    <div className="an-tiles">
      <Tile label="Artworks" value={fmt(t.artworks)} sub={`${fmt(t.shortlisted)} shortlisted · ${fmt(t.selected)} selected`} />
      <Tile label="Schools" value={fmt(t.schools)} sub="with artworks in this view" />
      <Tile label="Unique students" value={fmt(t.students)} sub="each student counted once" />
      <Tile label="UAE students" value={fmt(t.uae)} sub={share(t.uae, t.uae + t.nonUae) + " of students with a nationality"} tone="deep" />
      <Tile label="Non-UAE students" value={fmt(t.nonUae)} sub={share(t.nonUae, t.uae + t.nonUae)} />
      <Tile label="People tracked" value={fmt(t.people)} sub="evaluators, coordinators, reviewers" />
    </div>

    <Section title="Evaluation progress" sub="Where each pathway is, for the artworks in this view">
      <Card flush>
        <Table minw={900} empty="No pathways in this view." cols={["Pathway", "Stage", { h: "Open rounds", cls: "r" }, { h: "Round 1 scored", cls: "r" }, { h: "Shortlisted", cls: "r" }, { h: "Round 2 scored", cls: "r" }, { h: "Selected", cls: "r" }, { h: "In review", cls: "r" }]}
          rows={x.progress.map(p => [<span key="n"><b>{p.name}</b><span className="small faint"> · {fmt(p.entries)}</span></span>,
            <span key="s" className="small">{p.stage}</span>,
            p.rounds.length ? <div key="r" className="stack s4 an-rounds">{p.rounds.map(r => <div key={r.no} className="stack s2"><span className="small faint">Round {r.no} · fully scored{r.closes_on ? ` · closes ${dshort(r.closes_on)}${r.daysLeft != null ? ` (${r.daysLeft < 0 ? `${-r.daysLeft} days late` : r.daysLeft === 0 ? "today" : `${r.daysLeft} days left`})` : ""}` : ""}</span>
              <Prog pct={r.total ? (r.done / r.total) * 100 : 0} tone={r.daysLeft != null && r.daysLeft < 0 ? "warn" : ""} label={`${fmt(r.done)}/${fmt(r.total)}`} /></div>)}</div> : <span key="r" className="small faint">Not scoring</span>,
            <span key="a" className="num">{fmt(p.r1Scored)}</span>, <span key="b" className="num"><b>{fmt(p.shortlisted)}</b><span className="faint small"> {share(p.shortlisted, p.r1Scored)}</span></span>,
            <span key="c" className="num">{fmt(p.r2Scored)}</span>, <span key="d" className="num"><b>{fmt(p.selected)}</b><span className="faint small"> {share(p.selected, p.r2Scored)}</span></span>, <span key="e" className="num">{p.review || ""}</span>])} />
      </Card>
      <ChartCard title="Scores submitted per day" sub="Last 21 days, all evaluators" table={{ cols: ["Day", "Scores"], rows: x.daily.map(p => [p.day, p.n]) }}><DayLine points={x.daily} /></ChartCard>
    </Section>

    <Section title="Students" sub="Unique students in the artworks in this view">
      <div className="an-grid">
        <Split uae={t.uae} nonUae={t.nonUae} none={t.noNationality} />
        <Bars title="Students by gender" rows={x.charts.gender} unit="Students" />
        <Bars title="Students by grade" rows={x.charts.grade} unit="Students" top={16} />
        <Bars title="Students by cycle" rows={x.charts.cycle} unit="Students" sub="Cycle 1: KG to Grade 5 · Cycle 2: Grades 6 to 8 · Cycle 3: Grades 9 to 13" />
      </div>
    </Section>

    <Section title="Artworks and schools">
      <div className="an-grid">
        <Bars title="Artworks by region" rows={x.charts.region} unit="Artworks" />
        <Bars title="Artworks by pathway" rows={x.charts.pathway} unit="Artworks" />
        <Bars title="Artworks by subpathway" rows={x.charts.sub} unit="Artworks" />
        <Bars title="Artworks by school type" rows={x.charts.type} unit="Artworks" />
        <Bars title="Schools by region" rows={x.charts.schoolsRegion} unit="Schools" />
        <Bars title="Schools by school type" rows={x.charts.schoolsType} unit="Schools" />
      </div>
    </Section>

    <Card title="Student nationalities" sub={`${fmt(x.nationalities.length)} nationalities · each student counted once`} flush>
      <Table minw={520} empty="No students in this view." cols={["Nationality", { h: "Students", cls: "r" }, { h: "Share", cls: "r" }]}
        rows={x.nationalities.map(r => [r.label, <span key="n" className="num">{fmt(r.n)}</span>, <Prog key="p" pct={r.pct} label={p1(r.pct)} />])} />
    </Card>

    <Card title="People's progress" sub={PEOPLE[who].sub + ". Assigned counts everything they were given, so it doesn't go down as work is done."} flush
      right={<Seg value={who} onChange={setWho} items={peopleKinds.map(k => [k, `${PEOPLE[k].title} ${x.people[k].length}`])} />}>
      {peopleKinds.map(k => <div key={k} className={k === who ? "" : "an-ponly"}><h4 className="an-ph">{PEOPLE[k].title}</h4><PeopleTable kind={k} rows={x.people[k]} /></div>)}
    </Card>
    <p className="x-note">Updated {when(x.at)}. The page refreshes every minute.</p>
  </div>;
}
