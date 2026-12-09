"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, ListChecks, MessageSquare, Play, Terminal } from "lucide-react";
import { ENDPOINTS, ERRORS, type Endpoint, type Param } from "./endpoints";
import { GUIDES, MANUAL, type Article } from "./guides";

type Item = { kind: "article"; item: Article } | { kind: "endpoint"; item: Endpoint };

const card = "rounded-[28px] border border-slate-200 bg-white shadow-sm";
const label = "text-xs font-semibold uppercase tracking-[0.18em] text-violet-600";
const methodStyle = { GET: "bg-sky-50 text-sky-700", POST: "bg-violet-50 text-violet-700" } as const;
const json = (value: unknown) => JSON.stringify(value, null, 2);

const onHashChange = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
const noSubscribe = () => () => {};

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label="Copy"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
      className="rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white">
      {done ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );
}

function ParamTable({ title, params }: { title: string; params: Param[] }) {
  if (!params.length) return null;
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          <th className="px-6 py-3">{title}</th><th className="px-4 py-3">Type</th><th className="px-6 py-3 text-right">Required</th>
        </tr>
      </thead>
      <tbody>
        {params.map((p) => (
          <tr key={p.name} className="border-b border-slate-100 last:border-0">
            <td className="px-6 py-4">
              <p className="font-mono text-[13px] font-semibold text-slate-900">{p.name}</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">{p.description}</p>
            </td>
            <td className="px-4 py-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600">{p.type}</span></td>
            <td className="px-6 py-4 text-right text-[11px] font-semibold uppercase tracking-wider">
              {p.required ? <span className="text-violet-600">Required</span> : <span className="text-slate-400">Optional</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Console({ endpoint }: { endpoint: Endpoint }) {
  const [apiKey, setApiKey] = useState("");
  const [userId, setUserId] = useState("demo-student-1");
  const [body, setBody] = useState(endpoint.example ? json(endpoint.example) : "");
  const [result, setResult] = useState<{ status: number; ms: number; text: string } | null>(null);
  const [running, setRunning] = useState(false);
  const needsKey = endpoint.headers.some((h) => h.name === "X-API-Key");
  const field = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-mono text-sm text-slate-900 outline-none transition focus:border-slate-400";

  async function run() {
    setRunning(true);
    const started = performance.now();
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (needsKey) headers["X-API-Key"] = apiKey.trim();
      if (needsKey && userId.trim()) headers["X-End-User-Id"] = userId.trim();
      const response = await fetch(endpoint.path, { method: endpoint.method, headers, body: endpoint.method === "POST" ? body : undefined });
      const text = await response.text();
      let pretty = text;
      try { pretty = json(JSON.parse(text)); } catch {}
      setResult({ status: response.status, ms: Math.round(performance.now() - started), text: pretty });
    } catch (error) {
      setResult({ status: 0, ms: 0, text: String(error) });
    } finally {
      setRunning(false);
    }
  }

  return (
    <section id="console" className={`${card} scroll-mt-6 overflow-hidden`}>
      <div className="flex items-center justify-between border-b border-slate-100 px-7 py-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-slate-900 text-white"><Terminal size={18} /></span>
          <div>
            <p className="font-semibold tracking-tight text-slate-900">Try it</p>
            <p className="text-xs text-slate-400">Send a real request to this endpoint</p>
          </div>
        </div>
        <span className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500">
          <span className="size-2 rounded-full bg-emerald-500" /> Live
        </span>
      </div>

      {endpoint.serverOnly ? (
        <div className="p-7 text-sm leading-6 text-slate-600">
          This endpoint only accepts calls from your server, so it can&apos;t run from the browser. Call it from your backend, for example:
          <pre className="mt-4 overflow-auto rounded-2xl bg-slate-900 p-5 font-mono text-xs leading-6 text-slate-100">
            {`curl -X POST $FUTURE_ATLAS_URL${endpoint.path} \\\n  -H "X-API-Key: $FUTURE_ATLAS_API_KEY" -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(endpoint.example)}'`}
          </pre>
        </div>
      ) : (
        <div className="grid gap-6 p-7 lg:grid-cols-2">
          <div className="space-y-4">
            {needsKey && (
              <>
                <label className="block text-sm font-medium text-slate-700">X-API-Key
                  <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="FA_AiT_…" autoComplete="off" className={field} />
                </label>
                <label className="block text-sm font-medium text-slate-700">X-End-User-Id
                  <input value={userId} onChange={(e) => setUserId(e.target.value)} className={field} />
                </label>
                <p className="text-xs leading-5 text-slate-400">
                  For testing only: the key is sent from this browser, so this site&apos;s address must be on the key&apos;s allowed origins. In production, call from your server.
                </p>
              </>
            )}
            {endpoint.method === "POST" && (
              <label className="block text-sm font-medium text-slate-700">Request body
                <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} spellCheck={false}
                  className="mt-2 w-full rounded-2xl bg-slate-900 p-5 font-mono text-xs leading-6 text-slate-100 outline-none" />
              </label>
            )}
            <button type="button" onClick={run} disabled={running || (needsKey && !apiKey.trim())}
              className="flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-40">
              <Play size={14} fill="currentColor" /> {running ? "Sending…" : "Send request"}
            </button>
          </div>
          <div className="flex min-h-72 flex-col overflow-hidden rounded-2xl bg-slate-900">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3 text-xs text-slate-400">
              <span>Response</span>
              {result && <span className={result.status >= 200 && result.status < 300 ? "text-emerald-400" : "text-rose-400"}>{result.status || "Error"} · {result.ms} ms</span>}
            </div>
            <pre className="flex-1 overflow-auto p-5 font-mono text-xs leading-6 text-slate-200">{result?.text ?? "Send a request to see the response."}</pre>
          </div>
        </div>
      )}
    </section>
  );
}

function EndpointView({ endpoint, origin }: { endpoint: Endpoint; origin: string }) {
  const url = `${origin}${endpoint.path}`;
  return (
    <>
      <section className={`${card} p-7 sm:p-9`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${methodStyle[endpoint.method]}`}>{endpoint.method}</span>
              <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500">{endpoint.group}</span>
              <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500">
                {endpoint.headers.some((h) => h.name === "X-API-Key") ? "API key" : "Public"}
              </span>
            </div>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-900 sm:text-4xl">{endpoint.title}</h1>
          </div>
          <a href="#console" className="flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">
            <Play size={14} fill="currentColor" /> Try it
          </a>
        </div>
        <div className="mt-7 flex items-center gap-4 rounded-2xl bg-slate-900 py-3 pl-5 pr-3">
          <span className="font-mono text-xs font-bold text-violet-300">{endpoint.method}</span>
          <code className="min-w-0 flex-1 truncate font-mono text-sm text-white">{url}</code>
          <CopyButton text={url} />
        </div>
        <p className="mt-6 max-w-3xl leading-7 text-slate-500">{endpoint.description}</p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className={`${card} overflow-hidden`}>
          <p className="flex items-center gap-2 px-7 py-5 font-semibold tracking-tight text-slate-900">
            <ListChecks size={17} className="text-violet-500" /> Request parameters
          </p>
          <ParamTable title="Header" params={endpoint.headers} />
          <ParamTable title="Body" params={endpoint.body} />
          {!endpoint.headers.length && !endpoint.body.length && <p className="px-7 pb-7 text-sm text-slate-500">No parameters.</p>}
        </section>
        <section className="space-y-6">
          {endpoint.example !== undefined && (
            <div className={`${card} overflow-hidden`}>
              <p className="px-7 py-5 font-semibold tracking-tight text-slate-900">Example request</p>
              <pre className="overflow-auto border-t border-slate-100 bg-slate-50/60 p-7 font-mono text-xs leading-6 text-slate-700">{json(endpoint.example)}</pre>
            </div>
          )}
          <div className={`${card} overflow-hidden`}>
            <p className="px-7 py-5 font-semibold tracking-tight text-slate-900">Response <span className="ml-1 text-sm font-medium text-emerald-600">200</span></p>
            <pre className="overflow-auto border-t border-slate-100 bg-slate-50/60 p-7 font-mono text-xs leading-6 text-slate-700">{json(endpoint.response)}</pre>
          </div>
        </section>
      </div>

      {(endpoint.questions || endpoint.prompts) && (
        <section className={`${card} overflow-hidden`}>
          <p className="flex items-center gap-2 px-7 py-5 font-semibold tracking-tight text-slate-900">
            <MessageSquare size={17} className="text-violet-500" /> What the student answers
          </p>
          {endpoint.questions && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  <th className="w-12 px-7 py-3">#</th><th className="px-4 py-3">Question</th><th className="px-7 py-3">Options</th>
                </tr>
              </thead>
              <tbody>
                {endpoint.questions.map(([question, options], i) => (
                  <tr key={question} className="border-b border-slate-100 align-top last:border-0">
                    <td className="px-7 py-4 text-slate-400">{i + 1}</td>
                    <td className="px-4 py-4 font-medium text-slate-900">{question}</td>
                    <td className="px-7 py-4 leading-6 text-slate-500">{options}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {endpoint.prompts && (
            <div className="flex flex-wrap gap-2 border-t border-slate-100 px-7 py-5">
              <span className="mr-1 py-1.5 text-xs text-slate-400">Suggested chat prompts:</span>
              {endpoint.prompts.map((p) => <span key={p} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-600">{p}</span>)}
            </div>
          )}
        </section>
      )}

      <Console key={endpoint.id} endpoint={endpoint} />
    </>
  );
}

function ErrorsView() {
  return (
    <section className={`${card} overflow-hidden`}>
      <div className="px-7 py-6 sm:px-9">
        <p className={label}>Reference</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-900">Error codes</h1>
        <p className="mt-3 leading-7 text-slate-500">
          Errors return <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs">{"{ error: { code, message, retryable, retryAfter, requestId } }"}</code>.
          On 429 or 503, wait the <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs">Retry-After</code> seconds and retry once.
        </p>
      </div>
      <table className="w-full text-left text-sm">
        <tbody>
          {ERRORS.map(([code, meaning]) => (
            <tr key={code} className="border-t border-slate-100">
              <td className="whitespace-nowrap px-7 py-4 font-mono text-xs font-semibold text-slate-900 sm:px-9">{code}</td>
              <td className="px-7 py-4 text-slate-500">{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The API reference (guides + endpoints) or the user manual, with a sidebar. The open page lives in the URL hash. */
export default function ApiDocs({ variant }: { variant: "api" | "manual" }) {
  const items: Item[] = variant === "api"
    ? [...GUIDES.map((item) => ({ kind: "article" as const, item })), ...ENDPOINTS.map((item) => ({ kind: "endpoint" as const, item }))]
    : MANUAL.map((item) => ({ kind: "article" as const, item }));
  const hash = useSyncExternalStore(onHashChange, () => window.location.hash.slice(1), () => "");
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const showErrors = variant === "api" && hash === "errors";
  const current = items.find((i) => i.item.id === hash) ?? items[0];
  const groups = [...new Set(items.map((i) => i.item.group))];

  function select(id: string) {
    history.pushState(null, "", `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const navItem = (id: string, title: string, active: boolean, method?: Endpoint["method"]) => (
    <button key={id} type="button" onClick={() => select(id)}
      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm transition ${active ? "bg-slate-900 font-medium text-white" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
      {method && <span className={`w-11 shrink-0 rounded-full py-0.5 text-center text-[10px] font-bold ${active ? "bg-white/15 text-white" : methodStyle[method]}`}>{method}</span>}
      <span className="truncate">{title}</span>
    </button>
  );

  return (
    <div className="flex gap-6">
      <aside className={`${card} sticky top-6 hidden max-h-[calc(100vh-3rem)] w-72 shrink-0 flex-col self-start overflow-hidden lg:flex`}>
        <div className="border-b border-slate-100 px-6 py-5">
          <p className={label}>{variant === "api" ? "API · v1" : "Guide"}</p>
          <p className="mt-1.5 text-lg font-semibold tracking-tight text-slate-900">{variant === "api" ? "Documentation" : "User manual"}</p>
        </div>
        <nav className="flex-1 overflow-y-auto p-3">
          {groups.map((group) => (
            <div key={group} className="mb-3">
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">{group}</p>
              {items.filter((i) => i.item.group === group).map((i) =>
                navItem(i.item.id, i.item.title, !showErrors && i.item.id === current.item.id, i.kind === "endpoint" ? i.item.method : undefined))}
            </div>
          ))}
          {variant === "api" && (
            <div className="mb-3">
              <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Reference</p>
              {navItem("errors", "Error codes", showErrors)}
            </div>
          )}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 space-y-6">
        <select value={showErrors ? "errors" : current.item.id} onChange={(e) => select(e.target.value)}
          className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm lg:hidden">
          {items.map((i) => <option key={i.item.id} value={i.item.id}>{i.item.group} · {i.item.title}</option>)}
          {variant === "api" && <option value="errors">Reference · Error codes</option>}
        </select>

        {showErrors ? <ErrorsView /> : current.kind === "endpoint" ? <EndpointView endpoint={current.item} origin={origin} /> : (
          <article className={`${card} p-7 sm:p-10`}>
            <p className={label}>{current.item.group}</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-slate-900 sm:text-4xl">{current.item.title}</h1>
            <p className="mt-2 text-slate-400">{current.item.summary}</p>
            <div className="mt-8 max-w-3xl border-t border-slate-100 pt-8">{current.item.body}</div>
          </article>
        )}
      </div>
    </div>
  );
}
