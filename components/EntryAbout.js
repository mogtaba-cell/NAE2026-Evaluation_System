"use client";
import { useLang as useSharedLang, LangToggle, AR_FONT } from "@/components/lang";
import { useUi } from "@/components/i18n";
import { gradeKey, gradeAr } from "@/lib/grades";
// "About the entry": title, description and the student's reflections, in English, Arabic or both side by side.

const Q = [["influence", "Did anyone or anything influence your idea?"], ["enjoy", "What was the most enjoyable part of creating your work?"], ["focus", "What elements did you focus on, and why?"]];
// Language switching lives in components/lang.js so the scoring form follows the same choice.
export const useLang = e => useSharedLang(e?.id, !!(e?.description_en || e?.title_en), !!(e?.description_ar || e?.title_ar));

const Missing = ({ ar }) => <p className="faint small" style={ar ? { direction: "rtl", textAlign: "right" } : undefined}>{ar ? "لا يوجد وصف بالعربية" : "No English text was submitted."}</p>;

function Block({ en, ar, lang, big, stack }) {
  const style = big ? { fontSize: 16, lineHeight: "24px", fontWeight: 600 } : undefined;
  const EN = en ? <p style={style} dir="auto">{en}</p> : <Missing />;
  const AR = ar ? <p className="rtl" lang="ar" style={{ ...style, fontFamily: AR_FONT }}>{ar}</p> : <Missing ar />;
  if (lang === "both") return stack ? <div className="stack" style={{ gap: 10 }}>{EN}<div style={{ borderTop: "1px dashed var(--rule)", paddingTop: 10 }}>{AR}</div></div> : <div className="x-grid2" style={{ gap: 16 }}><div>{EN}</div><div>{AR}</div></div>;
  return lang === "ar" ? AR : EN;
}

export default function EntryAbout({ e, compact, showStudents, students = [], onEdit, noConsent }) {
  const [lang, setLang] = useLang(e); const { t, ar: uiAr } = useUi();
  const gr = g => (uiAr && g ? gradeAr(gradeKey(g)) : g);
  const refl = Q.filter(([k]) => e.reflections?.[k]);
  const group = e.registration_type === "Group" || (!e.registration_type && e.group_name);
  const details = [["Pathway", t.name(e.pathway)], ["Subpathway", t.name(e.sub)], ["People of Determination", e.pod ? t.podYes : null], ["Size", e.size_text], ["Medium", e.medium], ["Artwork type", group ? t.group : t.individual], ["Group name", group ? e.group_name : null], ["Students", e.students_count ? t.nStudents(e.students_count) : null], ["Grade", e.grades_text]].filter(x => x[1]);
  return <section className="card x-about">
    <div className="card-h"><div className="tt"><h3>{t.about}</h3><span className="sub">{(e.manual_fields || []).length ? t.asSubC : t.asSub}</span></div>{onEdit && <button type="button" className="btn ghost sm" onClick={onEdit}>{t.editDetails}</button>}<LangToggle lang={lang} onChange={setLang} bothLabel={t.both} /></div>
    <div className="stack" style={{ gap: 16 }}>
      {details.length > 0 && <div className={`x-facts${compact ? " sm" : ""}`}>{details.map(([k, v]) => <div key={k}><span>{t.facts[k] || k}</span><b dir="auto">{v}</b></div>)}</div>}
      <Block en={e.title_en} ar={e.title_ar} lang={lang} big stack={compact} />
      <div className="stack s8"><span className="label">{t.desc}</span><Block en={e.description_en} ar={e.description_ar} lang={lang} stack={compact} /></div>
      {refl.length > 0 && <div className="x-qa">{refl.map(([k, q]) => <div key={k}><b>{t.refl[k] || q}</b><p dir="auto" className={/[؀-ۿ]/.test(e.reflections[k]) ? "rtl" : ""} style={{ whiteSpace: "pre-wrap" }}>{e.reflections[k]}</p></div>)}</div>}
      {showStudents && students.length > 0 && <div className="stack s8"><span className="label">{t.studentsH}</span><div className="x-stu">{students.map((s, i) => <div key={i}><div className="who">
        <b dir="auto">{lang === "ar" ? s.name_ar || s.name_en : s.name_en || s.name_ar || `Student ${i + 1}`}</b>
        <span dir="auto">{[s.nationality, gr(s.grade), !noConsent && s.consent === false ? "No showcase consent" : null].filter(Boolean).join(" · ")}</span></div></div>)}</div></div>}
    </div>
  </section>;
}
