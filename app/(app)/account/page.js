"use client";
import { useState } from "react";
import { api, useMeta, PageHead, Card, Field, Btn, Banner } from "@/components/ui";
import { useUi } from "@/components/i18n";

export default function Account() {
  const meta = useMeta(); const me = meta?.data?.me; const { t } = useUi();
  const [f, setF] = useState({ current: "", next: "", again: "" }); const [msg, setMsg] = useState(null); const [busy, setBusy] = useState(false);
  async function save(e) { e.preventDefault(); if (f.next !== f.again) return setMsg(["bad", t.pwMismatch]); setBusy(true); try { await api("/api/auth/password", { body: f }); setMsg(["ok", t.pwChanged]); setF({ current: "", next: "", again: "" }); setTimeout(() => location.assign("/"), 900); } catch (x) { setMsg(["bad", x.message]); } setBusy(false); }
  return <>
    <PageHead title={t.yourAccount} sub={me ? `${me.name} · ${me.username}` : ""} />
    <Card title={t.changePw} className="" ><form className="stack" style={{ maxWidth: 420 }} onSubmit={save}>
      {msg && <Banner tone={msg[0]} title={msg[1]} />}
      <Field label={t.curPw}><input className="input" type="password" autoComplete="current-password" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></Field>
      <Field label={t.newPw} help={t.pwHelp}><input className="input" type="password" autoComplete="new-password" value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></Field>
      <Field label={t.newPw2}><input className="input" type="password" autoComplete="new-password" value={f.again} onChange={e => setF({ ...f, again: e.target.value })} /></Field>
      <div><Btn type="submit" v="primary" busy={busy} disabled={f.next.length < 10 || !f.current}>{t.changePw}</Btn></div>
    </form></Card>
  </>;
}
