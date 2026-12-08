"use client";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MetaProvider, ToastProvider, useMeta, Banner, Btn, Modal } from "@/components/ui";
import { NAV } from "@/components/nav";
import NavIcon, { iconFor } from "@/components/NavIcon";
import { UiCtx, useUi, useUiLang, UiSwitch, AR_FONT } from "@/components/i18n";

const ROLE_LABEL = { admin: "Administrator", coordinator: "Coordinator", evaluator: "Evaluator", management: "Management", storage: "Logistics", leadership: "HQ", proofreader: "Proofreader", reviewer: "Reviewer" };

function isOn(href, path, sp) {
  const [p, qs] = href.split("?");
  if (qs) return path === p && sp.toString().includes(qs);
  if (p === "/dashboard") return path === p;
  if (path === p && sp.get("scope")) return false;
  return path === p || path.startsWith(p + "/");
}

const initials = n => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const railMode = () => typeof window !== "undefined" && window.matchMedia("(min-width: 901px)").matches;

// The navigation: a slim icon rail on wide screens (a bubble slides to the page you're on, names show on hover),
// and a drawer with the names on small screens.
function Side({ session, onNav }) {
  const path = usePathname(); const sp = useSearchParams();
  const navRef = useRef(null); const [ind, setInd] = useState(null); const [ready, setReady] = useState(false);
  const [pend, setPend] = useState(null); const [tip, setTip] = useState(null);
  const groups = NAV[session.role] || [];
  const { t, on: tr } = useUi(); const L = k => (tr && t.nav[k]) || k; const role = (tr && t.role[session.role]) || ROLE_LABEL[session.role];
  async function signOut() { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; }
  const place = useCallback(() => {
    const nav = navRef.current; if (!nav) return;
    const el = (pend && nav.querySelector(`a[data-href="${CSS.escape(pend)}"]`)) || nav.querySelector("a.on");
    setInd(el ? { y: el.offsetTop, x: el.offsetLeft, w: el.offsetWidth, h: el.offsetHeight } : null);
    // keep the page you're on in view when the list is taller than the screen
    if (el && (el.offsetTop < nav.scrollTop || el.offsetTop + el.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTo({ top: Math.max(0, el.offsetTop - nav.clientHeight / 2), behavior: "smooth" });
  }, [pend]);
  useLayoutEffect(() => { place(); }, [place, path, sp]);
  useEffect(() => { setPend(null); }, [path, sp]);
  useEffect(() => { if (ind && !ready) { const t = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(t); } }, [ind, ready]);
  useEffect(() => { const r = () => place(); window.addEventListener("resize", r); return () => window.removeEventListener("resize", r); }, [place]);
  const show = (label, sub) => e => { if (!railMode()) return; const r = e.currentTarget.getBoundingClientRect(); setTip({ label, sub, top: r.top + r.height / 2, left: r.right + 14, on: true }); };
  const hide = () => setTip(t => t ? { ...t, on: false } : t);
  const tipProps = (label, sub) => ({ onMouseEnter: show(label, sub), onFocus: show(label, sub), onMouseLeave: hide, onBlur: hide });
  return <aside className="side" aria-label="Main navigation">
    <div className="logo"><span className="mark" aria-hidden="true">N</span><span className="names"><b>NAE 2026</b><span>{tr ? t.system : "Evaluation System"}</span></span></div>
    <nav className={`nav${ind ? " has-ind" : ""}`} ref={navRef} onScroll={hide}>
      <span className={`rail-ind${ready ? " ready" : ""}`} aria-hidden="true" style={ind ? { transform: `translate(${ind.x}px, ${ind.y}px)`, width: ind.w, height: ind.h, opacity: 1 } : { opacity: 0 }} />
      {groups.map(([g0, items]) => { const g = L(g0); return <div className="nav-group" key={g0}><span className="gl">{g}</span>
        {items.map(([href, label0]) => { const label = L(href) === href ? label0 : L(href); const on = isOn(href, path, sp); return <Link key={href} href={href} data-href={href} className={on ? "on" : ""} aria-current={on ? "page" : undefined} aria-label={label}
          onClick={() => { setPend(href); hide(); onNav(); }} {...tipProps(label, g)}><NavIcon name={iconFor(href)} /><span className="nl">{label}</span></Link>; })}</div>; })}
    </nav>
    <div className="grow" />
    <div className="me">
      <Link href="/account" className="me-av" aria-label={`Account: ${session.name}`} onClick={() => { hide(); onNav(); }} {...tipProps(session.name, role)}>{initials(session.name)}</Link>
      <div className="who"><b>{session.name}</b><span>{role}</span></div>
      <div className="stack s4 me-links" style={{ alignItems: "flex-end" }}><Link href="/account" onClick={onNav} style={{ fontSize: 12, color: "var(--ink3)" }}>{tr ? t.account : "Account"}</Link><a onClick={signOut} role="button" tabIndex={0}>{tr ? t.signOut : "Sign out"}</a></div>
      <button type="button" className="me-out" aria-label={tr ? t.signOut : "Sign out"} onClick={signOut} {...tipProps(tr ? t.signOut : "Sign out")}><NavIcon name="signout" size={18} /></button>
    </div>
    {tip && <div className={`rail-tip${tip.on ? " on" : ""}`} style={{ top: tip.top, left: tip.left }} role="tooltip"><b>{tip.label}</b>{tip.sub && <span>{tip.sub}</span>}</div>}
  </aside>;
}

const GROUP = { coordinator: "Coordinators", evaluator: "Evaluators", management: "Management", storage: "Logistics", leadership: "HQ", proofreader: "Proofreaders", reviewer: "Reviewers", admin: "Admins" };
// Admins: see the system exactly as someone else would (read only).
function ViewAs({ session }) {
  const [open, setOpen] = useState(false); const [groups, setGroups] = useState(null); const [f, setF] = useState(""); const [busy, setBusy] = useState(null);
  async function load() { setOpen(true); if (!groups) { const r = await fetch("/api/view-as"); const j = await r.json(); setGroups(j.groups || []); } }
  async function pick(id) { setBusy(id); const r = await fetch("/api/view-as", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account_id: id }) }); if (r.ok) window.location.href = "/"; else setBusy(null); }
  async function stop() { setBusy("stop"); await fetch("/api/view-as", { method: "DELETE" }); window.location.href = "/dashboard"; }
  if (session.viewAs) return <Btn sm v="primary" busy={busy === "stop"} onClick={stop}>Back to my account</Btn>;
  if (session.role !== "admin") return null;
  const t = f.trim().toLowerCase();
  return <><Btn sm onClick={load} title="See the system as another user would">View as…</Btn>
    <Modal open={open} title="View the system as" sub="You'll see exactly what they see. Nothing can be changed while viewing as someone." onClose={() => setOpen(false)}>
      <input className="input" placeholder="Search by name or username" value={f} onChange={e => setF(e.target.value)} autoFocus />
      {!groups ? <p className="muted">Loading…</p> : <div className="stack" style={{ gap: 14, maxHeight: "55vh", overflow: "auto" }}>{groups.map(g => { const ppl = g.people.filter(p => !t || p.name.toLowerCase().includes(t) || p.username.toLowerCase().includes(t)); return ppl.length ? <div key={g.role} className="stack s8"><span className="label" style={{ fontWeight: 700, color: "var(--deep)" }}>{GROUP[g.role] || g.role}</span>
        {ppl.map(p => <button key={p.id} type="button" className="va-row" disabled={!!busy} onClick={() => pick(p.id)}><b>{p.name}</b><span>{p.username}</span>{busy === p.id && <span>Opening…</span>}</button>)}</div> : null; })}</div>}
    </Modal></>;
}

// The program everyone works in; every page shows that program. Only shown as a menu when there's a choice.
function ProgramSwitch({ meta }) {
  const cur = meta?.data?.program; const list = meta?.data?.programs || [];
  const [busy, setBusy] = useState(false); const { ar } = useUi();
  if (!cur) return <span className="strong">NAE</span>;
  if (list.length < 2) return <span className="strong">{cur.name}</span>;
  async function change(id) { setBusy(true); await fetch("/api/programs", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }); window.location.reload(); }
  return <label className="prog-sw" title="The program you're working in">
    <span className="lb hide-s">{ar ? "البرنامج" : "Program"}</span>
    <select className="select" value={cur.id || ""} disabled={busy} onChange={e => change(e.target.value)} aria-label="Program">{list.map(g => <option key={g.id} value={g.id}>{g.name}{g.status === "setup" ? " (setting up)" : g.status === "closed" ? " (closed)" : g.status === "archived" ? " (archived)" : ""}</option>)}</select>
  </label>;
}

function Top({ session, onMenu, ui, setUi }) {
  const meta = useMeta(); const router = useRouter(); const [q, setQ] = useState("");
  const { t, on: tr } = useUi();
  const canSearch = session.role !== "evaluator";
  return <header className="top">
    <button type="button" className="btn secondary icon menu-btn" title={tr ? t.menu : "Menu"} aria-label={tr ? t.menu : "Menu"} onClick={onMenu}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M4 12h16M4 18h16" /></svg></button>
    <ProgramSwitch meta={meta} />
    <span className="sp" />
    {canSearch && <form className="hide-s search" style={{ width: 300 }} onSubmit={e => { e.preventDefault(); if (q.trim()) router.push(`/entries?q=${encodeURIComponent(q.trim())}`); }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="faint"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
      <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Code, reference ID, student or school" aria-label="Search artworks" /></form>}
    {tr && <UiSwitch lang={ui} onChange={setUi} />}
    <ViewAs session={session} />
  </header>;
}

export default function Shell({ session, children }) {
  const [open, setOpen] = useState(false);
  const path = usePathname(); const router = useRouter(); const mainRef = useRef(null); const first = useRef(true);
  // evaluators: the whole page in English or Arabic (the switch is in the top bar)
  const ev = session.role === "evaluator"; const [ui0, setUi] = useUiLang(); const ui = ev ? ui0 : "en"; const ar = ui === "ar";
  useEffect(() => { setOpen(false); }, [path]);
  // a soft fade as each page comes in (no remount, so pages keep their state)
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = mainRef.current; if (!el?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.7,.2,1)" });
  }, [path]);
  // a temporary password must be changed before using the system
  useEffect(() => { if (session.mcp && path !== "/account") router.replace("/account"); }, [session.mcp, path]); // eslint-disable-line
  return <UiCtx.Provider value={{ lang: ui, on: ev }}><MetaProvider><ToastProvider>
    <div className={`app${open ? " nav-open" : ""}`} onClick={e => { if (open && e.target.classList?.contains("app")) setOpen(false); }}>
      <Side session={session} onNav={() => setOpen(false)} />
      <div className={`main${ar ? " is-rtl" : ""}`} dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"} style={ar ? { fontFamily: AR_FONT } : undefined}>
        <Top session={session} onMenu={() => setOpen(o => !o)} ui={ui} setUi={setUi} />
        <main className="content" id="main" ref={mainRef}>
          {session.viewAs && <div className="va-bar">Viewing the system as <b>{session.name}</b> ({ROLE_LABEL[session.role]}). Read only: nothing can be changed. Signed in as {session.viewAs.byName}.</div>}
          {session.mcp && path !== "/account" && <TempPw />}
          {children}
        </main>
      </div>
    </div>
  </ToastProvider></MetaProvider></UiCtx.Provider>;
}
function TempPw() { const { t } = useUi(); return <Banner tone="warn" title={t.tempPw} action={<Btn sm href="/account">{t.changePw}</Btn>}>{t.tempPwBody}</Banner>; }
