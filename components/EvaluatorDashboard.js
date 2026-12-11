"use client";
// The evaluator's own dashboard (English or Arabic, following the page language): how much of their scoring is done,
// what's waiting, their sessions, each round's progress for the whole panel, and what they scored last.
import { Card, Btn, Badge, Prog, Empty, fmt } from "@/components/ui";
import { useUi } from "@/components/i18n";

const L = {
  en: {
    hello: h => (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"),
    cont: "Continue scoring", sessions: "My evaluations",
    progress: "My progress", of: (a, b) => `${fmt(a)} of ${fmt(b)} scores submitted`, left: n => n ? `${fmt(n)} still to score` : "Nothing left to score",
    today: "Today", week: "Last 7 days", allTime: "All time",
    waiting: n => `${fmt(n)} artwork${n === 1 ? " is" : "s are"} waiting in your queue`, waitingSub: "Pick up where you left off. Your drafts are saved.",
    liveNow: "A session you're on is live now", liveSub: "Open the session to see the artworks.",
    allDone: "You're all done for now", allDoneSub: "New artworks appear in your queue when a round you're on opens.",
    open: "Open", rounds: "My rounds", roundsSub: "Your scores, and how far all evaluators on the round have got",
    round: (p, n) => `${p} · Round ${n}`, closes: (d, n) => `closes ${d}${n == null ? "" : n < 0 ? ` · ${-n} days late` : n === 0 ? " · today" : ` · ${n} days left`}`,
    mine: "My scores", panel: "All evaluators", noRounds: "No open rounds for you right now.",
    ses: "My evaluation sessions", noSes: "No sessions planned for you.", live: "Live", todayB: "Today", planned: "Planned",
    arts: n => `${fmt(n)} artworks`, self: (a, b) => `${fmt(a)} of ${fmt(b)} scored`, coordEnters: (a, b) => `The coordinator enters the scores in the room · ${fmt(a)} of ${fmt(b)} entered`,
    recent: "Recently scored", noRecent: "Artworks you score appear here.", rnd: n => `Round ${n}`,
    notLinked: "Your account isn't linked to an evaluator yet", notLinkedSub: "Ask the admin to link it, then this page shows your work."
  },
  ar: {
    hello: h => (h < 12 ? "صباح الخير" : "مساء الخير"),
    cont: "متابعة التقييم", sessions: "تقييماتي",
    progress: "تقدّمي", of: (a, b) => `تم إرسال ${fmt(a)} من ${fmt(b)} تقييم`, left: n => n ? `متبقٍّ ${fmt(n)} للتقييم` : "لا يوجد ما تبقّى للتقييم",
    today: "اليوم", week: "آخر 7 أيام", allTime: "الإجمالي",
    waiting: n => `${fmt(n)} من الأعمال بانتظارك في قائمتك`, waitingSub: "تابع من حيث توقفت، فمسوداتك محفوظة.",
    liveNow: "جلسة أنت فيها جارية الآن", liveSub: "افتح الجلسة لعرض الأعمال.",
    allDone: "أنهيت كل ما هو مطلوب منك حالياً", allDoneSub: "تظهر الأعمال الجديدة في قائمتك عند فتح جولة أنت مكلّف بها.",
    open: "فتح", rounds: "جولاتي", roundsSub: "تقييماتك، ومدى تقدّم جميع المقيّمين في الجولة",
    round: (p, n) => `${p} · الجولة ${n}`, closes: (d, n) => `تُغلق ${d}${n == null ? "" : n < 0 ? ` · متأخرة ${-n} يوم` : n === 0 ? " · اليوم" : ` · متبقٍّ ${n} يوم`}`,
    mine: "تقييماتي", panel: "جميع المقيّمين", noRounds: "لا توجد جولات مفتوحة لك حالياً.",
    ses: "جلسات التقييم", noSes: "لا توجد جلسات مخطط لها لك.", live: "جارية", todayB: "اليوم", planned: "مخطط لها",
    arts: n => `${fmt(n)} عمل`, self: (a, b) => `قيّمت ${fmt(a)} من ${fmt(b)}`, coordEnters: (a, b) => `يُدخل المنسق التقييمات في القاعة · تم إدخال ${fmt(a)} من ${fmt(b)}`,
    recent: "آخر ما قيّمته", noRecent: "تظهر هنا الأعمال التي تقيّمها.", rnd: n => `الجولة ${n}`,
    notLinked: "حسابك غير مرتبط بمقيّم بعد", notLinkedSub: "اطلب من المسؤول ربطه، وستعرض هذه الصفحة عملك بعد ذلك."
  }
};
const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const daysTo = d => (d ? Math.ceil((Date.parse(d + "T23:59:59+04:00") - Date.now()) / 864e5) : null);

function Ring({ pct }) {
  const r = 44, c = 2 * Math.PI * r;
  return <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`${pct}%`}>
    <circle cx="56" cy="56" r={r} fill="none" stroke="var(--mist2)" strokeWidth="12" />
    <circle cx="56" cy="56" r={r} fill="none" stroke="var(--deep)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} transform="rotate(-90 56 56)" />
    <text x="56" y="62" textAnchor="middle" fontSize="22" fontWeight="800" fill="var(--deep)">{pct}%</text>
  </svg>;
}

export default function EvaluatorDashboard({ d, me }) {
  const { t, ar } = useUi(); const l = L[ar ? "ar" : "en"];
  const h = +new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Dubai" });
  const first = String(me?.name || "").split(" ")[0];
  const head = <div className="ph"><div className="t"><h1>{l.hello(h)}{first ? `${ar ? "، " : ", "}${first}` : ""}</h1><p className="sub">{new Date().toLocaleDateString(ar ? "ar-AE" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dubai" })}</p></div>
    <div className="acts"><Btn href="/sessions">{l.sessions}</Btn><Btn v="primary" href="/queue">{l.cont}</Btn></div></div>;
  if (!d.linked) return <div className="db">{head}<Empty title={l.notLinked}>{l.notLinkedSub}</Empty></div>;
  const T = d.totals; const leftN = T.mine - T.done; const onlineLeft = T.online - T.onlineDone;
  const live = d.sessions.find(s => s.status === "live");
  const titleOf = r => (ar ? r.title_ar || r.title_en : r.title_en || r.title_ar) || r.code;
  const when = iso => { const x = new Date(iso); return `${t.date(new Date(x.getTime() + 4 * 36e5).toISOString().slice(0, 10))} · ${x.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" })}`; };

  return <div className="db">
    {head}
    <div className="ev-hero">
      <Card title={l.progress}>
        <div className="ev-ring"><Ring pct={pc(T.done, T.mine)} /><div className="tx"><b>{l.of(T.done, T.mine)}</b><span>{l.left(leftN)}</span></div></div>
        <div className="db-day"><div><b>{fmt(T.today)}</b><span>{l.today}</span></div><div><b>{fmt(T.week)}</b><span>{l.week}</span></div><div><b>{fmt(T.allTime)}</b><span>{l.allTime}</span></div></div>
      </Card>
      <div className="ev-cta">
        {live ? <><div className="stack s8"><h3>{l.liveNow}</h3><p><b dir="auto" style={{ color: "#fff" }}>{live.title}</b></p><p>{l.liveSub}</p></div><Btn v="primary" href={`/sessions/${live.id}`}>{l.open}</Btn></>
          : onlineLeft > 0 ? <><div className="stack s8"><h3>{l.waiting(onlineLeft)}</h3><p>{l.waitingSub}</p></div><Btn v="primary" href="/queue">{l.cont}</Btn></>
          : <><div className="stack s8"><h3>{l.allDone}</h3><p>{l.allDoneSub}</p></div></>}
      </div>
    </div>

    <Card title={l.rounds} sub={l.roundsSub}>
      {d.rounds.length ? <div className="db-list">{d.rounds.map(r => <div className="it" key={r.id}>
        <div className="tx"><b>{l.round(t.name(r.pathway), r.round_no)}</b><span>{r.closes_on ? l.closes(t.date(r.closes_on), daysTo(r.closes_on)) : ""}</span></div>
        <div className="pg"><span className="small faint">{l.mine}</span><Prog pct={pc(r.myDone, r.mine)} tone={r.myDone >= r.mine ? "ok" : ""} label={`${r.myDone}/${r.mine}`} /></div>
        <div className="pg"><span className="small faint">{l.panel}</span><Prog pct={pc(r.panelDone, r.panel)} label={`${pc(r.panelDone, r.panel)}%`} /></div>
      </div>)}</div> : <p className="muted" style={{ margin: 0 }}>{l.noRounds}</p>}
    </Card>

    <div className="db-2">
      <Card title={l.ses} right={<Btn sm v="ghost" href="/sessions">{l.sessions}</Btn>}>
        {d.sessions.length ? <div className="db-list">{d.sessions.map(s => <div className="it" key={s.id}>
          <div className="tx"><b dir="auto">{s.title}</b><span>{t.date(s.session_date)}{s.start_time ? ` · ${t.time(s.start_time, s.end_time)}` : s.time_text ? ` · ${s.time_text}` : ""}{s.venue ? ` · ${s.venue}` : ""} · {l.arts(s.artworks)}</span>
            <span>{s.self ? l.self(s.myDone, s.artworks) : l.coordEnters(s.myDone, s.artworks)}</span></div>
          <Badge tone={s.status === "live" ? "ok" : s.today ? "info" : ""}>{s.status === "live" ? l.live : s.today ? l.todayB : l.planned}</Badge>
          <Btn sm v={s.status === "live" ? "primary" : "secondary"} href={`/sessions/${s.id}`}>{l.open}</Btn></div>)}</div> : <p className="muted" style={{ margin: 0 }}>{l.noSes}</p>}
      </Card>
      <Card title={l.recent}>
        {d.recent.length ? <div className="db-list">{d.recent.map((r, i) => <div className="it" key={i}>
          <div className="tx"><b dir="auto">{titleOf(r)}</b><span><bdi className="code">{r.code}</bdi> · {l.rnd(r.round_no)} · {when(r.at)}</span></div></div>)}</div> : <p className="muted" style={{ margin: 0 }}>{l.noRecent}</p>}
      </Card>
    </div>
  </div>;
}
