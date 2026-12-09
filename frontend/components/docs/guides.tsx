import { useSyncExternalStore, type ReactNode } from "react";

export type Article = { id: string; group: string; title: string; summary: string; body: ReactNode };

export const H = ({ children }: { children: ReactNode }) => <h3 className="mt-8 text-lg font-semibold tracking-tight text-slate-900 first:mt-0">{children}</h3>;
export const P = ({ children }: { children: ReactNode }) => <p className="mt-3 leading-7 text-slate-600">{children}</p>;
export const C = ({ children }: { children: ReactNode }) => <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-slate-800">{children}</code>;
export const Pre = ({ children }: { children: string }) => (
  <pre className="mt-4 overflow-auto rounded-2xl bg-slate-900 p-5 font-mono text-xs leading-6 text-slate-100">{children}</pre>
);
export const Steps = ({ items }: { items: ReactNode[] }) => (
  <ol className="mt-4 space-y-3">
    {items.map((item, i) => (
      <li key={i} className="flex gap-3 leading-7 text-slate-600">
        <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">{i + 1}</span>
        <span>{item}</span>
      </li>
    ))}
  </ol>
);
export const Bullets = ({ items }: { items: ReactNode[] }) => (
  <ul className="mt-4 space-y-2">
    {items.map((item, i) => (
      <li key={i} className="flex gap-3 leading-7 text-slate-600"><span className="mt-3 size-1.5 shrink-0 rounded-full bg-violet-500" /><span>{item}</span></li>
    ))}
  </ul>
);
export const Note = ({ children }: { children: ReactNode }) => (
  <div className="mt-5 rounded-2xl border border-violet-100 bg-violet-50/60 px-5 py-4 text-sm leading-6 text-slate-700">{children}</div>
);

const noSubscribe = () => () => {};
/** The address of this Future Atlas deployment, which is also the API's base URL. */
function BaseUrl() {
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  return <C>{origin || "this site's address"}</C>;
}

const sessionExample = `// Node.js (your server), when a signed-in user opens the page with the tools.
const response = await fetch(\`\${FUTURE_ATLAS_URL}/api/v1/sessions\`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": process.env.FUTURE_ATLAS_API_KEY },
  body: JSON.stringify({ userId: user.id, origin: "https://www.example.com" }),
});
const { token, expiresAt } = await response.json();
// Put the token in the iframe URL below, or return it to your page for the 10-minute refresh.`;

/** Zoho's official embed code, unchanged: partners paste it as-is. */
const formEmbed = `<iframe id="ziframe_372854" aria-label="Future Atlas Contact from" frameborder="0"     style="height:500px;width:99%;border:none;" src='https://forms.zohopublic.in/onewindow/form/StudyAbroadApplicationForm/formperma/jGJIp30LCf30UXhfAyzC82bep7S1ZSGZNrIfqN28bJ4'>    
</iframe>

<script type="text/javascript">
(function() {
  try {
    var zf_frame = document.getElementById("ziframe_372854");
    var ifrmSrc = zf_frame.src;
        
        if (!((new RegExp("[?&]referrername=")).test(ifrmSrc))) {
            var rfr = window.location.href;
            
            try { 
                rfr = window.self !== window.top ? 
                    window.top.location.href : 
                    (/^https?:\\/\\/[\\w.-]+\\.[a-zA-Z]{2,}/i.test(rfr) ? rfr : "");
            } catch (e) {}
            
            if (rfr && rfr !== "") {
                if (rfr.length > 1800) {
                    var queryIndex = rfr.indexOf('?');
                    if (queryIndex > -1) {
                        rfr = rfr.substring(0, queryIndex);
                    }
                    if (rfr.length > 1800) {
                        rfr = rfr.substring(0, 1800);
                    }
                }
                ifrmSrc += ((ifrmSrc.indexOf('?') > 0) ? '&' : '?') + 'referrername=' + encodeURIComponent(rfr);
            }
        }
        if (zf_frame.src !== ifrmSrc) {
            zf_frame.src = ifrmSrc;
        }
  } catch (e) {}
})();
</script>`;

const serverExample = `// Node.js (your server). Never call this from the browser.
const response = await fetch(\`\${FUTURE_ATLAS_URL}/api/v1/ai\`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": process.env.FUTURE_ATLAS_API_KEY,
    "X-End-User-Id": student.id,          // your own id for the student
  },
  body: JSON.stringify({
    mode: "country",
    responseFormat: "structured",
    message: "Recommend the best study-abroad countries for this student.",
    inputs: { study: "Computer Science", budget: "No Preference", priority: "Low Cost" },
  }),
  signal: AbortSignal.timeout(90_000),
});

if (response.status === 429 || response.status === 503) {
  const wait = Number(response.headers.get("Retry-After") || 5);
  // show "Busy, one moment" to the student, wait \`wait\` seconds, retry once
}
const result = await response.json();   // { data, mode, requestId } or { error }`;

/** Developer guides shown above the endpoint reference. */
export const GUIDES: Article[] = [
  {
    id: "overview", group: "Getting started", title: "Overview & quick start",
    summary: "What the API does and how to make your first call.",
    body: (
      <>
        <P>The Future Atlas API gives your product the five study-abroad tools (countries, universities, scholarships, costs, eligibility) and a mentor chat. You build your own screens; the API returns structured data to draw them.</P>
        <H>Quick start</H>
        <Steps items={[
          <>Sign in to the <b>API keys</b> tab with your account email and create a key. Copy it: it is shown once.</>,
          <>Store it on your server as a secret, for example <C>FUTURE_ATLAS_API_KEY</C>.</>,
          <>From your server, call <C>POST /api/v1/ai</C> with the key and the student&apos;s answers.</>,
          <>Return the <C>data</C> (or chat <C>response</C>) to your own UI.</>,
        ]} />
        <Pre>{serverExample}</Pre>
        <H>Base URL</H>
        <P>Your base URL is <BaseUrl /> (the address of this portal). Every path in these docs goes after it, for example <BaseUrl /><C>/api/v1/ai</C>. There is one version, <C>v1</C>. In the examples, <C>FUTURE_ATLAS_URL</C> means this address.</P>
        <H>Two ways to integrate</H>
        <Bullets items={[
          <><b>API (your own UI):</b> your server calls <C>/api/v1/ai</C>. Covered by the AI tools reference.</>,
          <><b>Contact form:</b> paste our ready-made form into your page. See <b>Forms · Contact form</b>.</>,
          <><b>Embed (our UI on your site):</b> your server creates a session token and your page shows our tools in an iframe. See <b>Embedding the tools</b>.</>,
        ]} />
      </>
    ),
  },
  {
    id: "auth", group: "Getting started", title: "Authentication & security",
    summary: "API keys, end-user ids, and keeping the key secret.",
    body: (
      <>
        <P>Every call sends your key in the <C>X-API-Key</C> header. Keys start with <C>FA_AiT_</C>. There are no other credentials and no user login: your platform already knows who the student is.</P>
        <H>Keep the key on your server</H>
        <P>Anyone with the key can use your quota. Never put it in a web page, mobile app, or public repository. Your UI calls your backend, and your backend calls Future Atlas.</P>
        <Note>If a call ever arrives from a browser, its website must be one of the key&apos;s allowed origins, otherwise it is refused with <C>FA_ORIGIN_FORBIDDEN</C>. Server calls send no origin and are not affected.</Note>
        <H>Identify the student</H>
        <P>Send <C>X-End-User-Id</C> with your own stable id for the student (up to 128 characters, no email needed). Limits then apply per student, so hundreds of students can use the tools at once and one busy student can&apos;t slow down the rest.</P>
        <H>If a key leaks</H>
        <P>Open the API keys tab and click <b>Replace</b>: a new key is issued and the old one stops working at once. Update your server&apos;s secret with the new key.</P>
      </>
    ),
  },
  {
    id: "limits", group: "Getting started", title: "Limits, queue & retries",
    summary: "How busy times behave and how to retry.",
    body: (
      <>
        <P>There are no credits or daily quotas. Fair-use limits and a queue protect the service for everyone.</P>
        <Bullets items={[
          <><b>Per student</b> (with <C>X-End-User-Id</C>): one request at a time, up to 10 a minute.</>,
          <><b>Per key without a student id:</b> up to 120 a minute; calls run in parallel.</>,
          <><b>Per account:</b> up to 600 a minute across all students.</>,
          <><b>Queue:</b> at busy times requests wait their turn for up to ~25 seconds instead of failing.</>,
          <><b>Cache:</b> an identical question is answered instantly.</>,
        ]} />
        <H>Retrying</H>
        <P>On <C>429</C> or <C>503</C>, read the <C>Retry-After</C> header, wait that many seconds and retry once. Show the student a friendly &ldquo;busy, one moment&rdquo; message rather than an error.</P>
        <H>Timeouts</H>
        <P>Most answers take 2–5 seconds. Allow up to 90 seconds for the request before giving up.</P>
        <H>Support</H>
        <P>Every response has an <C>X-Request-ID</C> header (also <C>requestId</C> in the body). Include it when you report a problem.</P>
      </>
    ),
  },
  {
    id: "streaming", group: "Getting started", title: "Streaming answers",
    summary: "Show the answer word by word as it is written.",
    body: (
      <>
        <P>Add <C>&quot;stream&quot;: true</C> to the body, or send <C>Accept: text/event-stream</C>. The response is Server-Sent Events:</P>
        <Pre>{`event: meta
data: {"requestId":"req_…","mode":"mentor"}

event: delta
data: {"text":"Start with "}

event: delta
data: {"text":"your course and budget…"}

event: done
data: {"response":"Start with your course and budget…","mode":"mentor","requestId":"req_…"}`}</Pre>
        <P>Append each <C>delta</C> text to the screen. <C>done</C> carries the same object as a normal response. An <C>error</C> event carries <C>{"{ error: { code, message } }"}</C>. Your server can forward the stream to your UI unchanged.</P>
      </>
    ),
  },
  {
    id: "embedding", group: "Getting started", title: "Embedding the tools",
    summary: "Show our ready-made tools inside your site, no second login.",
    body: (
      <>
        <P>If you prefer our UI, embed it. Your users never sign in to Future Atlas: your server vouches for them.</P>
        <Steps items={[
          <>Add your site&apos;s address (e.g. <C>https://www.example.com</C>) to the key&apos;s allowed origins.</>,
          <>When a signed-in user opens the page, your server calls <C>POST /api/v1/sessions</C> with <C>{"{ userId, origin }"}</C> and gets a 15-minute <C>token</C>.</>,
          <>Your page shows the iframe below, with that token in its address.</>,
          <>Every ~10 minutes, get a fresh token and post it into the iframe so long visits keep working.</>,
        ]} />
        <Pre>{sessionExample}</Pre>
        <Pre>{`<iframe id="future-atlas" src="https://futureatlas.example.com/embed?token=TOKEN"
        style="width:100%;height:800px;border:0" allow="clipboard-write"></iframe>

<script>
  // Refresh: fetch a new token from YOUR server, then hand it to the iframe.
  setInterval(async () => {
    const { token } = await fetch("/my-server/future-atlas-token").then(r => r.json());
    document.getElementById("future-atlas").contentWindow
      .postMessage({ type: "future-atlas:session", token }, "https://futureatlas.example.com");
  }, 10 * 60 * 1000);
</script>`}</Pre>
        <Note>In the snippets, replace <C>https://futureatlas.example.com</C> with <BaseUrl />. The embed only loads on the origin the token was made for. Other sites see &ldquo;Access restricted&rdquo;, so nobody can copy your iframe to use your quota.</Note>
      </>
    ),
  },
  {
    id: "forms", group: "Forms", title: "Contact form",
    summary: "Let students ask a counsellor to contact them.",
    body: (
      <>
        <P>Students can ask a Future Atlas counsellor to contact them. The only way to add this to your site is our ready-made form: there is no API for contact details. Every request lands in the same inbox, tagged with the page it was sent from.</P>
        <H>Add the form</H>
        <P>Copy this code into the page where the form should appear. It works on any website or builder that accepts HTML. You may change the <C>height</C> to fit your layout; leave everything else as it is.</P>
        <Pre>{formEmbed}</Pre>
        <Note>Use the snippet exactly as given. The short script only adds your page address to each entry; without it, entries still arrive but we can&apos;t tell they came from your site.</Note>
        <Bullets items={[
          <>Only send a student&apos;s details with their consent to be contacted.</>,
          <>If you embed our tools, add the contact form to your page as well; the embedded tools don&apos;t include it.</>,
          <>No API key or setup is needed for the form, and it doesn&apos;t count toward your API limits.</>,
        ]} />
      </>
    ),
  },
];

/** Plain-language manual for account owners. */
export const MANUAL: Article[] = [
  {
    id: "signin", group: "User manual", title: "Signing in",
    summary: "How account owners get into this portal.",
    body: (
      <>
        <Steps items={[
          <>Open this portal and enter your account email.</>,
          <>We email you a one-time code. Enter it to sign in. No password is needed.</>,
          <>Only emails registered as account owners can sign in. To add or remove an owner, contact Future Atlas.</>,
        ]} />
        <P>Click <b>Sign out</b> at the top when you finish on a shared computer.</P>
      </>
    ),
  },
  {
    id: "keys", group: "User manual", title: "Managing API keys",
    summary: "Create, replace and revoke keys.",
    body: (
      <>
        <H>Create a key</H>
        <Steps items={[
          <>Open the <b>API keys</b> tab.</>,
          <>Enter a name you&apos;ll recognise, e.g. the website or partner it&apos;s for.</>,
          <>Choose when it expires: Never, 30 days, 90 days, 1 year or a custom date.</>,
          <>Enter allowed origins, one per line (e.g. <C>https://www.example.com</C>). Needed for embedding and for browser testing; server calls ignore them.</>,
          <>Click <b>Create API key</b> and copy it straight away. It is never shown again.</>,
        ]} />
        <H>Replace or revoke</H>
        <Bullets items={[
          <><b>Replace</b> issues a new key and stops the old one. Use it if a key may have leaked.</>,
          <><b>Revoke</b> stops a key for good. Embedded sessions made with it end within 15 minutes.</>,
          <>Up to 10 keys can be active. Later you only see a key&apos;s prefix, never the full key.</>,
        ]} />
      </>
    ),
  },
  {
    id: "partners", group: "User manual", title: "Partners & white-label sites",
    summary: "Give each website or partner its own key.",
    body: (
      <>
        <P>Create a <b>separate key for each partner or website</b> you resell to. Name it after them and add only their site to its allowed origins.</P>
        <Bullets items={[
          <>You can cut off one partner by revoking their key, without affecting anyone else.</>,
          <>Each key has its own usage limits, so one partner can&apos;t use up another&apos;s capacity.</>,
          <>Partners can&apos;t create keys themselves: only signed-in account owners can.</>,
          <>Send each key privately (not in a shared chat or email thread), with the API documentation tab.</>,
        ]} />
      </>
    ),
  },
  {
    id: "contact-requests", group: "User manual", title: "Student contact requests",
    summary: "Where contact form entries go, from your site and from partners.",
    body: (
      <>
        <P>When a student asks to talk to a counsellor, their details arrive in the Future Atlas guidance form inbox, whether they used the form on our site or the copy of it a partner placed on their site.</P>
        <Bullets items={[
          <>Partners add the form by pasting our ready-made embed code into their site (<b>Forms · Contact form</b> in the API documentation). It is the only way: there is no API for contact details.</>,
          <>Each entry is tagged with the partner&apos;s website, so you can see which site it came from.</>,
          <>The form doesn&apos;t use API keys, so revoking a key doesn&apos;t remove it. Ask the partner to take the code off their site if needed.</>,
        ]} />
      </>
    ),
  },
  {
    id: "students", group: "User manual", title: "What students see",
    summary: "How each tool works for the student.",
    body: (
      <>
        <Steps items={[
          <>The student answers one question at a time by tapping an option. Long lists show four options and a <b>More</b> button.</>,
          <>Choosing <b>Other</b> opens a text box; the typed text is used instead.</>,
          <>The last button sends the answers. Results appear on the same screen in a few seconds.</>,
          <>Each tool also has a chat for follow-up questions, with suggested prompts to start.</>,
        ]} />
        <P>The questions and options for each tool are listed on that tool&apos;s page in the API documentation tab. Results are guidance, not official advice: students should confirm fees, rankings and deadlines on official sites.</P>
      </>
    ),
  },
  {
    id: "troubleshooting", group: "User manual", title: "Troubleshooting",
    summary: "Common messages and what to do.",
    body: (
      <Bullets items={[
        <><b>&ldquo;This account can&apos;t manage API keys&rdquo;:</b> your email isn&apos;t registered as an account owner. Contact Future Atlas.</>,
        <><b>&ldquo;Too many AI requests&rdquo;:</b> a student or key hit its per-minute limit. It clears within a minute.</>,
        <><b>&ldquo;Busy, one moment&rdquo;:</b> many students are asking at once. The request retries automatically.</>,
        <><b>&ldquo;Access restricted&rdquo; in an embed:</b> the site isn&apos;t on the key&apos;s allowed origins, or the token expired. Check the origin and token refresh.</>,
        <><b>Invalid or expired key:</b> the key was revoked, replaced or passed its expiry. Create a new one.</>,
      ]} />
    ),
  },
];
