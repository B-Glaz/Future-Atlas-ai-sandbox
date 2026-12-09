"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase";

/**
 * Sign-in for account owners only (API keys, documentation, manual). Visitors using the tools never sign in.
 * Uses a one-time code sent by email, so owning the inbox is the proof of identity; the backend then
 * confirms the email is a registered owner (ADMIN_EMAILS) before anything is shown.
 */
const AdminFetch = createContext<((input: string, init?: RequestInit) => Promise<Response>) | null>(null);

export function useAdminFetch() {
  const value = useContext(AdminFetch);
  if (!value) throw new Error("useAdminFetch must be used inside AdminGate.");
  return value;
}

/** Sign out after 24 hours with no activity. Using the portal, or any API call on the owner's keys, counts as activity. */
const IDLE_LIMIT_MS = 24 * 60 * 60 * 1000;
const LAST_ACTIVE = "future-atlas-admin-last-active";

const lastActive = () => Number(localStorage.getItem(LAST_ACTIVE) || 0);
const markActive = () => localStorage.setItem(LAST_ACTIVE, String(Date.now()));

/** Turns Supabase's sign-in errors into messages an account owner can act on. */
function signInMessage(message: string) {
  if (/sending|smtp|email/i.test(message) && !/invalid|rate/i.test(message)) return "We couldn't send the sign-in email right now. Please try again in a few minutes, or contact Future Atlas if it keeps happening.";
  if (/rate|too many|seconds/i.test(message)) return "Too many codes requested. Please wait a minute and try again.";
  if (/expired|invalid|token/i.test(message)) return "That code is wrong or has expired. Check the latest email, or request a new code.";
  return message;
}

export default function AdminGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [check, setCheck] = useState<{ userId: string; allowed: boolean; problem?: string } | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const adminFetch = useCallback((input: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (session) headers.set("Authorization", `Bearer ${session.access_token}`);
    return fetch(input, { ...init, headers });
  }, [session]);

  // Confirm the email is a registered owner, and count recent API key calls as activity.
  const userId = session?.user.id;
  const token = session?.access_token;
  useEffect(() => {
    if (!userId || !token) return;
    void fetch("/api/api-keys", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (response.status === 401) return void supabase.auth.signOut({ scope: "local" });
        const body = await response.json().catch(() => ({}));
        const keys: Array<{ last_used_at: string | null }> = body.keys ?? [];
        const keyUsed = Math.max(0, ...keys.map((key) => Date.parse(key.last_used_at || "") || 0));
        if (keyUsed > lastActive()) localStorage.setItem(LAST_ACTIVE, String(keyUsed));
        // 401/403 = not an owner; anything else is a server problem, so show its message instead of "No access".
        const problem = response.ok || response.status === 401 || response.status === 403 ? undefined : body.error?.message || `The server returned an error (${response.status}). Please try again shortly.`;
        setCheck({ userId, allowed: response.ok, problem });
      })
      .catch(() => setCheck({ userId, allowed: false, problem: "Couldn't reach the server. Check your connection and try again." }));
    // Only re-check when a different person signs in, not on every hourly token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Idle sign-out: checked on load (after key activity is counted) and every minute while open.
  const allowed = check?.userId === userId && check?.allowed;
  useEffect(() => {
    if (!allowed) return;
    if (!lastActive()) markActive();
    const expireIfIdle = () => { if (Date.now() - lastActive() > IDLE_LIMIT_MS) void supabase.auth.signOut({ scope: "local" }); };
    expireIfIdle();
    let last = 0;
    const onActivity = () => { if (Date.now() - last > 60_000) { last = Date.now(); markActive(); } };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((name) => window.addEventListener(name, onActivity, { passive: true }));
    const timer = setInterval(expireIfIdle, 60_000);
    return () => { clearInterval(timer); events.forEach((name) => window.removeEventListener(name, onActivity)); };
  }, [allowed]);

  const signedInAs = session && (
    <div className="mb-6 flex items-center justify-between text-sm text-slate-500">
      <span className="truncate">Signed in as {session.user.email}</span>
      <button type="button" onClick={() => void supabase.auth.signOut({ scope: "local" })} className="rounded-full border border-slate-200 bg-white px-4 py-1.5 font-medium text-slate-700 hover:text-slate-900">Sign out</button>
    </div>
  );

  if (loading) return <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8 text-sm text-slate-500">Checking sign-in…</p>;
  if (!session) return <div className="mx-auto max-w-md"><CodeSignIn /></div>;
  if (check?.userId !== session.user.id) return <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-8 text-sm text-slate-500">Checking access…</p>;
  if (!check.allowed) {
    return (
      <div className="mx-auto max-w-md">
        {signedInAs}
        <div className="rounded-[28px] border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">{check.problem ? "Service unavailable" : "No access"}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">{check.problem || "This email isn't registered as an account owner. Sign out and use your registered email, or contact Future Atlas."}</p>
        </div>
      </div>
    );
  }
  return (
    <AdminFetch.Provider value={adminFetch}>
      {signedInAs}
      {children}
    </AdminFetch.Provider>
  );
}

function CodeSignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    const { error: authError } = sent
      ? await supabase.auth.verifyOtp({ email, token: code.trim(), type: "email" })
      : await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase() });
    setBusy(false);
    if (authError) return setError(signInMessage(authError.message));
    if (!sent) setSent(true);
    else markActive();
  }

  const field = "mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm";
  return (
    <form className="rounded-[28px] border border-slate-200 bg-white p-7 shadow-sm" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <h2 className="text-lg font-semibold text-slate-900">Account owner sign-in</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {sent ? `Enter the code we emailed to ${email}.` : "For account owners only. We'll email you a one-time code."}
      </p>
      <label className="mt-4 block text-sm font-medium text-slate-700">
        {sent ? "Code" : "Email"}
        {sent
          ? <input required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value)} className={field} />
          : <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={field} placeholder="you@company.com" />}
      </label>
      {error && <p className="mt-3 text-sm text-rose-700" role="alert">{error}</p>}
      <button type="submit" disabled={busy} className="mt-5 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white disabled:opacity-60">
        {busy ? "Please wait…" : sent ? "Verify code" : "Email me a code"}
      </button>
    </form>
  );
}
