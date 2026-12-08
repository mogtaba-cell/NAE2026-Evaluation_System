"use client";
import DisplayPick from "@/components/DisplayPick";
import CanEvaluate, { WithCoordinator } from "@/components/CanEvaluate";
import VariantPick from "@/components/VariantPick";
// Rubric scoring form. Used by evaluators in their queue and by admins correcting scores.
import { useEffect, useMemo, useState } from "react";
import { api, Btn, Banner, Badge, useToast, Modal, Field, Check } from "@/components/ui";
import { useLang, LangToggle, CritText, critName, hasArabic, scoreLang, SL, AR_FONT } from "@/components/lang";
import { answersOf, qLabel, qAsk } from "@/lib/questions";
import ChoicePick from "@/components/ChoicePick";
import { useUi } from "@/components/i18n";

export const total = (criteria, s) => Math.ceil((criteria || []).reduce((a, c) => a + Number(s?.[c.key] || 0) * Number(c.weight || 0), 0) / 100 - 1e-9);
export const gradeFor = (t, bands) => { const b = [...(bands || [{ grade: "A", min: 80 }, { grade: "B", min: 50 }, { grade: "C", min: 0 }])].sort((x, y) => y.min - x.min).find(x => t >= x.min); return b ? b.grade : ""; };

export default function ScoreForm({ code, round, mine, evaluatorId, sessionId, onSaved, title, framing, pod, onPod, notVisible, physical, variants, variant, onVariant }) {
  const toast = useToast();
  const crit = round?.rubric?.criteria || [];
  const [lang0, setLang] = useLang(round?.rubric?.version_id || round?.id); const ui = useUi();
  // evaluators: the page language (top bar) decides; others choose here
  const lang = ui.on ? ui.lang : scoreLang(lang0), ar = lang === "ar", T = SL[lang], U = ui.on ? ui.t : null;
  const [s, setS] = useState({}); const [ans, setAns] = useState({}); const [comment, setComment] = useState(""); const [toRev, setToRev] = useState(false); const [nv, setNv] = useState(null); const [canEv, setCanEv] = useState(false);
  const [busy, setBusy] = useState(null); const [err, setErr] = useState(null); const [confirm, setConfirm] = useState(false);
  const bands = round?.rubric?.grade_bands; const qs = round?.rubric?.questions || [];
  const fr0 = () => ({ display_option: framing?.display_option || null, display_note: framing?.display_note || "", size_class: framing?.size_class || null });
  const [fr, setFr] = useState(fr0);
  useEffect(() => { setFr(fr0()); }, [code, framing?.display_option, framing?.display_note, framing?.size_class]); // eslint-disable-line
  useEffect(() => { setS(mine?.scores || {}); setAns(answersOf(mine, qs)); setComment(mine?.comment || ""); setToRev(!!mine?.to_review); setErr(null); setCanEv(!!mine); }, [code, round?.id, mine?.id, mine?.status]); // eslint-disable-line
  const done = mine?.status === "submitted";
  const filled = crit.filter(c => s[c.key] !== "" && s[c.key] != null).length;
  const t = useMemo(() => total(crit, s), [crit, s]);
  const bad = c => { const v = s[c.key]; if (v === "" || v == null) return false; const n = Number(v); return !Number.isInteger(n) || n < 0 || n > 100; };
  const ready = filled === crit.length && !crit.some(bad) && qs.every(x => typeof ans[x.key] === "boolean" && (!ans[x.key] || !x.options?.length || (ans[`${x.key}_choice`] && ans[`${x.key}_choice`] !== "Other: ")));
  async function save(submit) {
    setBusy(submit ? "submit" : "draft"); setErr(null);
    try {
      const r = await api("/api/scores", { body: { entry_code: code, round_no: round.round_no, scores: s, answers: ans, to_review: toRev, comment, submit, evaluator_id: evaluatorId, session_id: sessionId, ...(framing ? { display: { option: fr.display_option || null, note: fr.display_note || null, size_class: fr.size_class || null } } : {}) } });
      toast(U ? (submit ? U.submittedT(code, r.total) : U.draftSaved) : submit ? `Submitted ${code}: total ${r.total}` : "Draft saved"); setConfirm(false); onSaved && onSaved(submit, r);
    } catch (e) { setErr(e.message); setConfirm(false); } finally { setBusy(null); }
  }
  async function notVis() {
    setBusy("nv"); setErr(null);
    try { const r = await api(`/api/entries/${encodeURIComponent(code)}/visibility`, { body: { action: "not_visible", note: nv, round_no: round.round_no } }); toast(r.note); setNv(null); onSaved && onSaved(false, r); }
    catch (e) { setErr(e.message); setNv(null); } finally { setBusy(null); }
  }
  if (notVisible) return <section className="card"><WithCoordinator nv={notVisible} /></section>;
  if (!round?.rubric) return <Banner tone="warn" title={ui.t.noPub}>{ui.t.noPubB(round?.round_no)}</Banner>;
  return <section className={`card score-card${ar ? " is-ar" : ""}`} dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"} style={ar ? { fontFamily: AR_FONT } : undefined}>
    <div className="card-h"><div className="tt"><h3>{title || T.yourScore}</h3><span className="sub">{(U || ui.t).formSub(round.round_no, round.rubric.code, round.rubric.version, round.status !== "open")}</span></div><div className="row nowrap" style={{ gap: 8 }}>{!ui.on && <LangToggle lang={lang} onChange={setLang} both={false} />}{done ? <Badge tone="ok">{(U || ui.t).submitted}</Badge> : mine ? <Badge>{(U || ui.t).draft}</Badge> : null}</div></div>
    {lang !== "en" && !hasArabic(crit) && <p className="faint small">{(U || ui.t).noArRubric}</p>}
    {err && <Banner tone="bad" title={err} />}
    {!physical && !done && <CanEvaluate code={code} roundNo={round.round_no} sessionId={sessionId} T={T} ar={ar} value={canEv} onYes={() => setCanEv(true)} onDone={r => onSaved && onSaved(false, r)} />}
    {(physical || done || canEv) && variants?.length > 0 && <VariantPick code={code} variants={variants} value={variant} ar={ar} disabled={done || !!mine} onDone={onVariant} />}
    {(physical || done || canEv) && !(variants?.length > 0 && !variant) && <>
    <div className="stack" style={{ gap: 0 }}>
      {crit.map(c => <div key={c.key} className="f3-crit"><div className="lab"><CritText c={c} lang={lang} /></div>
        <input className={`sc-in${bad(c) ? " f3-err" : ""}`} inputMode="numeric" aria-label={(U || ui.t).range(ar ? c.label_ar || c.label : c.label)} placeholder="0–100" disabled={done} value={s[c.key] ?? ""} onChange={e => setS({ ...s, [c.key]: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) })} /></div>)}
      {qs.map(x => <div key={x.key} className="f3-crit"><div className="lab"><div><b>{qLabel(x, ar)}</b><span>{qAsk(x, ar)}{x.pass_yes ? T.identityReq : ""}</span></div>{ans[x.key] === true && <ChoicePick q={x} ar={ar} disabled={done} value={ans[`${x.key}_choice`]} onChange={v => setAns({ ...ans, [`${x.key}_choice`]: v })} />}</div>
        <span className="f3-yn lg"><button type="button" disabled={done} className={ans[x.key] === true ? "on" : ""} onClick={() => setAns({ ...ans, [x.key]: true })}>{T.yes}</button><button type="button" disabled={done} className={ans[x.key] === false ? "on" : ""} onClick={() => setAns({ ...ans, [x.key]: false, [`${x.key}_choice`]: undefined })}>{T.no}</button></span></div>)}
    </div>
    {framing && <div className="f3-crit"><div className="lab"><b>{T.framing}</b><span>{T.framingQ}</span></div>
      <DisplayPick value={fr} disabled={done} ar={ar} onSave={p => setFr(f => ({ ...f, ...(p.option !== undefined ? { display_option: p.option, display_note: p.note || "" } : {}), ...(p.size_class !== undefined ? { size_class: p.size_class } : {}) }))} /></div>}
    <Field label={T.comment}><textarea className="textarea" rows={2} value={comment} disabled={done} onChange={e => setComment(e.target.value)} placeholder={T.commentPh} /></Field>
    <div className="sc-ticks">
      <Check label={T.toReview} disabled={done} checked={toRev} onChange={setToRev} />
      {onPod && <Check label={T.pod} checked={!!pod} onChange={onPod} />}
      {physical && !done && <CanEvaluate mode="match" code={code} roundNo={round.round_no} sessionId={sessionId} T={T} ar={ar} onDone={r => onSaved && onSaved(false, r)} />}
    </div>
    <div className="x-tot"><div className="stack s4"><span className="s">{T.wtotal}</span><span className="v">{filled ? t : "–"}</span></div><div className="stack s4"><span className="s">{T.grade}</span><span style={{ fontSize: 18, fontWeight: 600 }}>{filled ? gradeFor(t, bands) : "–"}</span></div><span className="s" style={{ marginInlineStart: "auto" }}>{T.of(filled, crit.length)}</span></div>
    {!done && <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}><Btn onClick={() => save(false)} busy={busy === "draft"} disabled={!!busy}>{T.saveDraft}</Btn><Btn v="primary" disabled={!ready || !!busy} onClick={() => setConfirm(true)}>{T.submit}</Btn></div>}
    </>}
    {done && <p className="x-note">{(U || ui.t).cantChange}</p>}
    <Modal open={confirm} title={(U || ui.t).confirmT} sub={(U || ui.t).confirmSub(code, round.round_no)} onClose={() => setConfirm(false)} footer={<><Btn onClick={() => setConfirm(false)}>{(U || ui.t).back}</Btn><Btn v="primary" busy={busy === "submit"} onClick={() => save(true)}>{(U || ui.t).submitN(t)}</Btn></>}>
      <table className="x-cmp"><thead><tr><th>{T.criterion}</th><th>{(U || ui.t).weight}</th><th>{(U || ui.t).score}</th></tr></thead><tbody>{crit.map(c => <tr key={c.key}><td dir="auto">{critName(c, lang)}</td><td>{c.weight}%</td><td>{s[c.key]}</td></tr>)}{qs.map(x => <tr key={x.key}><td>{qLabel(x, ar)}</td><td></td><td>{ans[x.key] ? `${T.yes}${ans[`${x.key}_choice`] ? ` · ${ans[`${x.key}_choice`]}` : ""}` : T.no}</td></tr>)}{toRev && <tr><td colSpan={3}>{(U || ui.t).sentReview}</td></tr>}<tr className="tot"><td>{T.total}</td><td></td><td>{t} · {gradeFor(t, bands)}</td></tr></tbody></table>
      <p className="muted">{(U || ui.t).confirmNote}</p>
    </Modal>

  </section>;
}
