"use client";
import { useState } from "react";
import { api, useToast } from "@/components/ui";
import { useUi } from "@/components/i18n";

// Poetry and similar: the evaluator looks at the submission, then picks its type (Written or Recital); that type's
// rubric is used. Locked once scoring has started.
export default function VariantPick({ code, variants, value, ar, disabled, onDone }) {
  const toast = useToast(); const ui = useUi(); const [busy, setBusy] = useState(null);
  if (!variants?.length) return null;
  async function pick(k) {
    if (k === value || busy) return; setBusy(k);
    try { const r = await api(`/api/entries/${encodeURIComponent(code)}/variant`, { body: { variant: k } }); const v = variants.find(x => x.key === k); toast(ui.on && v ? ui.t.typeChosen(ui.ar ? v.label_ar || v.label : v.label) : r.note); onDone && onDone(k); }
    catch (e) { toast(e.message, "err"); }
    setBusy(null);
  }
  return <div className={`ce-q${value ? " ok" : " ask"}`}>
    <div className="stack s4" style={{ flex: 1, minWidth: 0 }}><b className="small">{ar ? "ما نوع هذه المشاركة؟ يحدد ذلك معايير التقييم." : "What type of submission is this? It decides the rubric."}</b>
      {!value && <span className="small faint">{ar ? "اطّلع على الملف أولاً ثم اختر." : "Look at the submission first, then choose."}</span>}</div>
    <span className="f3-yn lg" role="group" aria-label={ar ? "نوع المشاركة" : "Type of submission"}>{variants.map(v => <button key={v.key} type="button" disabled={disabled || !!busy} className={value === v.key ? "on" : ""} onClick={() => pick(v.key)}>{ar ? v.label_ar || v.label : v.label}</button>)}</span>
  </div>;
}
