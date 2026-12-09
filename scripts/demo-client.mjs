// Local stand-in for a client's website, to test the login-free embed.
// Plays both parts of the client: its "server" mints a session token for a signed-in user,
// and its page shows the Future Atlas tools in an iframe. Run with `npm run demo:client`.
//
// Note: a real client calls POST /api/v1/sessions with its secret API key. This demo signs the
// token directly with the backend's local secret, so it works without creating a key first.
import http from "node:http";

import { issueSessionToken } from "../backend/lib/auth/signed-tokens.ts";

const PORT = 5173;
const ORIGIN = `http://localhost:${PORT}`;
const FRONTEND = process.env.DEMO_FRONTEND_URL || "http://localhost:3000";

const mint = () => issueSessionToken({ keyId: "demo-key", userId: "demo-user-1", origin: ORIGIN }).token;

http.createServer((request, response) => {
  if (request.url === "/token") {
    response.writeHead(200, { "Content-Type": "application/json" });
    return response.end(JSON.stringify({ token: mint() }));
  }
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(`<!doctype html>
<title>Demo client site</title>
<body style="margin:0;font-family:system-ui;background:#eef2ff">
  <header style="padding:14px 24px;background:#1e1b4b;color:white;display:flex;justify-content:space-between">
    <strong>Acme Study Portal (demo client)</strong><span>Signed in as demo-user-1</span>
  </header>
  <p style="padding:0 24px;color:#475569">Below is Future Atlas embedded with a session token. No second login.</p>
  <iframe id="fa" src="${FRONTEND}/embed?token=${mint()}" style="border:0;width:100%;height:calc(100vh - 110px)"></iframe>
  <script>
    // Refresh the 15-minute token every 10 minutes, as a real client page would.
    setInterval(async () => {
      const { token } = await (await fetch("/token")).json();
      document.getElementById("fa").contentWindow.postMessage({ type: "future-atlas:session", token }, "${FRONTEND}");
    }, 10 * 60 * 1000);
  </script>
</body>`);
}).listen(PORT, () => console.log(`Demo client site: ${ORIGIN}`));
