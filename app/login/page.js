"use client";
import { useEffect, useState } from "react";
import { useUiLang, UiSwitch, U, AR_FONT } from "@/components/i18n";

export default function LoginPage() {
  const [setup, setSetup] = useState(null);
  const [f, setF] = useState({ username: "", password: "", name: "" });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  // English or Arabic: the choice carries on to the evaluator pages after signing in
  const [lang, setLang] = useUiLang(); const ar = lang === "ar" && !setup; const t = U[ar ? "ar" : "en"];
  useEffect(() => { fetch("/api/auth/setup").then(r => r.json()).then(j => setSetup(!!j.needed)).catch(() => setSetup(false)); }, []);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch(setup ? "/api/auth/setup" : "/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { setErr(j.error || t.signInFail); return; }
    window.location.href = j.mustChange ? "/account" : "/";
  }
  return <div className="signin">
    <div className="sbox" dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"} style={ar ? { fontFamily: AR_FONT } : undefined}>
      <div className="row" style={{ alignItems: "flex-start", gap: 12 }}><div className="stack s4" style={{ flex: 1 }}><span className="strong" style={{ fontSize: 16 }}>NAE 2026</span><span className="faint">{t.system}</span></div>{!setup && <UiSwitch lang={lang} onChange={setLang} />}</div>
      <div className="stack s8"><h1>{setup ? "Create the first admin" : t.signIn}</h1>
        <p className="muted">{setup ? "No accounts exist yet. This account manages everyone else's logins." : t.signInSub}</p></div>
      <form className="stack" onSubmit={submit}>
        {setup && <div className="field"><label htmlFor="nm">Your name</label><input id="nm" className="input" value={f.name} onChange={set("name")} autoComplete="name" /></div>}
        <div className="field"><label htmlFor="un">{t.username}</label><input id="un" className="input" value={f.username} onChange={set("username")} autoComplete="username" autoFocus /></div>
        <div className="field"><label htmlFor="pw">{t.password}</label><input id="pw" className="input" type="password" value={f.password} onChange={set("password")} autoComplete={setup ? "new-password" : "current-password"} />
          {setup && <span className="help">At least 10 characters.</span>}</div>
        {err && <div className="banner bad" role="alert"><div className="bt"><b>{err}</b></div></div>}
        <button type="submit" className="btn primary" style={{ height: 40 }} disabled={busy || setup === null}>{busy ? t.signingIn : setup ? "Create account and sign in" : t.signIn}</button>
        {!setup && <span className="small faint">{t.forgot}</span>}
      </form>
    </div>
    <div className="foot"><span>Global Vision Training L.L.C</span><span>National Art Expressions 2026</span></div>
  </div>;
}
