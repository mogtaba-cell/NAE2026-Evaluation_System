import { NextResponse } from "next/server";
import { authenticate, signSession, setSessionCookie } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

// Sign-in throttling: 8 wrong passwords for a username within 15 minutes lock that username for 15 minutes;
// 40 failures from one network address lock the address. Counted in the database, so it holds across servers.
const USER_MAX = 8, IP_MAX = 40, WINDOW = 15, LOCK = 15;
const ipOf = request => (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
async function lockedUntil(keys) {
  const { data } = await db().from("nae_login_failures").select("key, locked_until").in("key", keys).gt("locked_until", new Date().toISOString());
  return (data || []).map(r => r.locked_until).sort().pop() || null;
}
const wait = until => { const m = Math.max(1, Math.ceil((Date.parse(until) - Date.now()) / 60000)); return `Too many wrong attempts. Try again in ${m} minute${m === 1 ? "" : "s"}, or ask the NAE operations team to reset your password.`; };

export async function POST(request) {
  const b = await request.json().catch(() => ({}));
  const username = String(b.username || "").trim().slice(0, 200), password = String(b.password || "").slice(0, 500);
  if (!username || !password) return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
  const keys = [`u:${username.toLowerCase()}`, `ip:${ipOf(request)}`];
  const locked = await lockedUntil(keys);
  if (locked) return NextResponse.json({ error: wait(locked) }, { status: 429 });
  const acc = await authenticate(username, password);
  if (!acc) {
    const [u, ip] = await Promise.all([
      db().rpc("nae_login_failed", { p_key: keys[0], p_max: USER_MAX, p_window_minutes: WINDOW, p_lock_minutes: LOCK }),
      db().rpc("nae_login_failed", { p_key: keys[1], p_max: IP_MAX, p_window_minutes: WINDOW, p_lock_minutes: LOCK })
    ]);
    const until = u.data || ip.data;
    if (until) {
      await audit({ sub: null, name: username, role: "system" }, "Sign-in locked after too many wrong passwords", "account", null, keys.join(" "));
      return NextResponse.json({ error: wait(until) }, { status: 429 });
    }
    return NextResponse.json({ error: "Wrong username or password." }, { status: 401 });
  }
  await Promise.all([db().from("nae_accounts").update({ last_login_at: new Date().toISOString() }).eq("id", acc.id), db().from("nae_login_failures").delete().eq("key", keys[0])]);
  const res = NextResponse.json({ ok: true, role: acc.role, mustChange: acc.must_change_password });
  await audit({ sub: acc.id, name: acc.display_name, role: acc.role }, "Signed in", "account", acc.id);
  return setSessionCookie(res, await signSession(acc));
}
