# Future Atlas docs

The document to give a client is [client-api.md](client-api.md).

The same contract is also served at `GET /api/v1/openapi`.

Older product and engineering notes live in `internal/`. The client API in `client-api.md` is the current contract.

## Architecture: separate frontend and backend

The repo is an npm workspace with three packages:

| Folder | What it is | Secrets it holds |
| --- | --- | --- |
| `frontend/` | Next.js pages and UI. Its `proxy.ts` forwards every `/api/*` request to the backend. | `INTERNAL_API_SECRET` only |
| `backend/` | Next.js API routes, Supabase, OpenRouter, credits, API keys, migrations. | All server secrets |
| `shared/` | Pure TypeScript used by both (types, SSE parsing, origin helpers, header names). | None |

Request flow: browser → `frontend /api/x` → frontend adds `x-fa-internal` (the shared secret),
`x-fa-client-ip` and `x-fa-visitor` → `backend /api/x`. Browsers only ever see the frontend's
domain, so cookies stay first-party and no CORS is needed. The backend URL is never sent to browsers.

The backend answers `404` to any request without a valid `x-fa-internal` secret, except the public
`/api/v1/*` API, which API-key clients may call directly. The forwarded client IP and visitor id are
only trusted when the secret is valid, so rate limits still apply per real visitor.

### Run locally

```bash
npm install
npm run dev          # backend on :4000, frontend on :3000 — open http://localhost:3000
```

Each app reads its own `.env.local` (see `frontend/.env.example` and `backend/.env.example`).
`INTERNAL_API_SECRET` must be the same 32+ character value in both.

### Deploy on Cloudflare Workers (two Workers, one repo)

Each app is its own Worker (`future-atlas-ai-sandbox` = backend, `future-atlas-ai` = frontend; the names must match the Worker names in Cloudflare), built with OpenNext.

**Option A, Cloudflare dashboard (deploys on every push):** Workers & Pages → Create → Import a
repository, twice. For each, set **Root directory** to `backend` or `frontend`, **Build command**
`npx opennextjs-cloudflare build` and **Deploy command** `npx wrangler deploy`.

**Option B, from your computer:** `npx wrangler login` once, then `npm run deploy -w backend` and
`npm run deploy -w frontend`.

Easiest way to set them: `npx wrangler login`, then `node scripts/cf-secrets.mjs` uploads everything from
`backend/.env.local` to both Workers as encrypted secrets. Or add them by hand under each Worker → Settings → Variables and Secrets (use type *Secret* for keys):

1. **Backend:** `INTERNAL_API_SECRET`, `OPENROUTER_API_KEY`, `SUPABASE_SECRET_KEY`,
   `API_TOKEN_SIGNING_SECRET`, `ADMIN_EMAILS` (comma-separated), `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and from a free Upstash Redis database (upstash.com)
   `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
2. **Frontend:** `BACKEND_URL` (the backend Worker's URL, no trailing slash), the same
   `INTERNAL_API_SECRET`, and the two `NEXT_PUBLIC_SUPABASE_*` values. Set the two
   `NEXT_PUBLIC_*` values as build variables too, because the browser code reads them at build time.

Check: `https://<backend>/api/v1/health` returns `"status":"ready"` and `"sharedState":"redis"`.
To test the Worker builds locally, copy each `.env.local` to `.dev.vars` and run `npm run preview -w <app>`.

## Embedding on a client's website (no second login)

The client keeps their own login. For each signed-in user, **their server** asks for a short-lived
session token with their secret API key, then puts it in the iframe URL:

```js
// On the client's server (never in the browser):
const res = await fetch("https://<backend>/api/v1/sessions", {
  method: "POST",
  headers: { "x-api-key": process.env.FUTURE_ATLAS_KEY, "Content-Type": "application/json" },
  body: JSON.stringify({ userId: currentUser.id, origin: "https://client-site.com" }),
});
const { token } = await res.json(); // valid 15 minutes, only on that origin

// In the page:
// <iframe src="https://<frontend>/embed?token=TOKEN"></iframe>
// To refresh before 15 minutes: iframe.contentWindow.postMessage({ type: "future-atlas:session", token }, "https://<frontend>")
```

- The secret key is refused if it's ever sent from a browser, and it can only create sessions.
- Only account owners in `ADMIN_EMAILS` can create or revoke keys, after an emailed one-time code
  on `/tokens`. No API key can create another key.
- The iframe can only be framed by the site named in the token.

## Handling hundreds of users at once

- **Fair queue:** at most `AI_MAX_CONCURRENT` AI calls run at once across all servers. Extra requests
  wait their turn (up to 25s) and start as others finish. Anyone still waiting gets "busy, try again",
  and the widget retries once automatically.
- **One at a time per person**, plus per-person, per-key and per-account requests-per-minute limits,
  so one user or one client can't push everyone else out.
- **Shared answer cache:** identical questions are answered from Redis without calling the AI.
- **Circuit breaker:** a model that fails 3 times in a row is skipped for 60s by every server.
  `GET /api/v1/health` reports how many models are available.
