export type Param = { name: string; type: string; required: boolean; description: string };

export type Question = [question: string, options: string];

export type Endpoint = {
  id: string;
  group: string;
  title: string;
  method: "GET" | "POST";
  path: string;
  description: string;
  headers: Param[];
  body: Param[];
  example?: unknown;
  response: unknown;
  /** For tools: the questions the student answers, and the chat prompts the tool suggests. */
  questions?: Question[];
  prompts?: string[];
  /** Server-only endpoints refuse browser calls, so the console can't run them. */
  serverOnly?: boolean;
};

const keyHeader: Param = { name: "X-API-Key", type: "string", required: true, description: "Your secret API key (FA_AiT_…). Server-side only." };
const userHeader: Param = { name: "X-End-User-Id", type: "string", required: false, description: "Your id for the student (max 128). Recommended: limits then apply per student." };
const aiHeaders = [keyHeader, userHeader];

const toolBody = (inputs: string): Param[] => [
  { name: "mode", type: "string", required: true, description: "The tool to run." },
  { name: "responseFormat", type: "\"structured\"", required: true, description: "Return structured data for your UI." },
  { name: "message", type: "string", required: true, description: "Instruction for the AI (max 8,000 characters)." },
  { name: "inputs", type: "object", required: true, description: inputs },
  { name: "stream", type: "boolean", required: false, description: "Stream the answer as Server-Sent Events." },
];

function tool(id: string, title: string, mode: string, description: string, inputs: Record<string, string>, message: string,
  questions: Question[], data: unknown, prompts: string[]): Endpoint {
  return {
    id, group: "AI tools", title, method: "POST", path: "/api/v1/ai", headers: aiHeaders,
    description: `${description} Each input is the option the student picked; for "Other", send the text they typed. For chat on this tool, send "mode": "${mode}" with the student's message and no responseFormat.`,
    body: toolBody(`Student answers: ${Object.keys(inputs).join(", ")}.`),
    example: { mode, responseFormat: "structured", message, inputs },
    response: { data, mode, requestId: "req_…" },
    questions, prompts,
  };
}

const studyAreas = "Computer Science & AI, Business & Management, Engineering, Medicine & Health, Data Science, Arts & Design, Other";
const countries = "Germany, United Kingdom, United States, Canada, France, Ireland, Other";
const grades = "90% or above, 80% – 89%, 70% – 79%, 60% – 69%, Below 60%, Other";

export const ENDPOINTS: Endpoint[] = [
  tool("country", "Country Explorer", "country", "Recommends study-abroad countries with a match score, description and tags for each.",
    { study: "Computer Science", budget: "No Preference", priority: "Low Cost" }, "Recommend the best study-abroad countries for this student.",
    [["What would you like to study?", "Computer Science, Business, Engineering, Medicine, Arts & Design, Other"],
     ["What's your approximate study budget?", "Under $15,000, $15,000 – $30,000, $30,000 – $50,000, No Preference, Other"],
     ["What's your top priority?", "Career & Jobs, PR Opportunities, Low Cost, Top Rankings, Scholarships, Other"]],
    { countries: [{ code: "DE", name: "Germany", score: 92, description: "Low or no tuition at public universities and strong tech jobs.", tags: ["Low Cost", "Post-study work"] }] },
    ["Which country is best for Computer Science?", "I want an affordable country", "Where can I work after graduation?"]),
  tool("university", "University Finder", "university", "Recommends best-fit universities for the student's field, country and budget.",
    { study: "Computer Science", country: "Germany", budget: "No Preference" }, "Recommend best-fit universities for this student's study preferences.",
    [["What would you like to study?", "Computer Science, Business & Management, Engineering, Medicine, Data Science & AI, Arts & Design, Other"],
     ["Where would you like to study?", countries],
     ["What's your approximate tuition budget?", "Under $15,000 / year, $15,000 – $30,000 / year, $30,000 – $50,000 / year, No Preference, Other"]],
    { universities: [{ name: "Technical University of Munich", shortName: "TUM", country: "Germany", location: "Munich", ranking: "Verify current ranking", tuition: "Check official tuition page", type: "Public", match: 90, highlights: ["Strong CS research", "Industry links"] }] },
    ["Find universities for Computer Science", "Show affordable universities in Germany", "I have 75%. What universities can I target?"]),
  tool("scholarship", "Scholarship Finder", "scholarship", "Recommends scholarships and funding options the student can apply for.",
    { country: "Germany", study: "Computer Science & AI", academic: "80% – 89%" }, "Recommend suitable study-abroad scholarships or funding options.",
    [["Where do you want to study?", countries], ["What would you like to study?", studyAreas], ["What's your academic performance?", grades]],
    { scholarships: [{ name: "DAAD Study Scholarship", provider: "DAAD", country: "Germany", amount: "Varies; check official provider", coverage: "Varies; check official provider", deadline: "Varies by programme/provider", type: "Merit", match: 85, tags: ["Master's", "Fully funded"] }] },
    ["Find scholarships for Master's students", "What scholarships are available in Europe?", "I need fully funded scholarships"]),
  tool("cost", "Cost Calculator", "cost", "Estimates tuition, living costs and the total for studying abroad, and compares it with the student's budget.",
    { country: "Germany", studyLevel: "Master's", course: "Computer Science / IT", budget: "Under ₹10 Lakhs" }, "Generate a personalized study-abroad cost estimate from the user's inputs.",
    [["Where are you planning to study?", "Germany, France, United Kingdom, United States, Canada, Australia, Ireland, Netherlands, New Zealand, Italy, Spain, Sweden, Finland, Denmark, Norway, Switzerland, Belgium, Austria, Poland, Portugal, Japan, South Korea, Singapore, United Arab Emirates, Other"],
     ["What level are you planning to study?", "Bachelor's, Master's, MBA, PhD, Diploma / Certificate, Other"],
     ["What do you want to study?", "Computer Science / IT, Engineering, Business / Management, Data Science / AI, Healthcare / Medicine, Arts & Design, Other"],
     ["What is your approximate annual budget?", "Under ₹10 Lakhs, ₹10–20 Lakhs, ₹20–30 Lakhs, ₹30–50 Lakhs, Above ₹50 Lakhs, I'm not sure, Other"]],
    { tuition: "₹0 – ₹3 Lakhs", accommodation: "₹4 – ₹6 Lakhs", living: "₹3 – ₹4 Lakhs", insurance: "₹1 Lakh", visa: "₹10,000", travel: "₹60,000", other: "₹50,000", total: "₹9 – ₹15 Lakhs", aiAnalysis: "Germany fits a tight budget because public universities charge little tuition.", budgetStatus: { label: "Close to budget", description: "Possible with part-time work or a scholarship." } },
    ["Calculate the cost of studying in Germany", "How much will a Master's in the UK cost?", "Compare Germany and France"]),
  tool("eligibility", "Eligibility Check", "eligibility", "Gives a preliminary eligibility assessment from grades, English score and study level.",
    { study: "Computer Science & AI", country: "Germany", academic: "70% – 79%", english: "IELTS 6.5", level: "Master's" }, "Create a preliminary study-abroad eligibility assessment for this student.",
    [["What would you like to study?", studyAreas], ["Where are you planning to study?", countries], ["What's your academic performance?", grades],
     ["What's your English proficiency?", "IELTS 7.0+, IELTS 6.5, IELTS 6.0, IELTS below 6.0, I haven't taken a test yet, Other"],
     ["What level do you want to study?", "Bachelor's, Master's, PhD / Doctorate, Other"]],
    { score: 78, status: "Likely eligible", summary: "Your grades and IELTS score meet most Master's requirements in Germany.", breakdown: [{ title: "Academics", status: "positive", description: "70–79% meets typical entry requirements." }, { title: "English", status: "caution", description: "Some programmes ask for IELTS 7.0." }], nextSteps: ["Shortlist programmes", "Check each programme's language requirement"] },
    ["Can I study Computer Science in Germany?", "I have 65%. Where can I apply?", "Check my Master's eligibility"]),
  {
    id: "mentor", group: "AI tools", title: "Mentor Chat", method: "POST", path: "/api/v1/ai",
    description: "Free-text chat with the study-abroad mentor. Send the latest 6 turns as history for context. Any tool mode (country, cost, …) also accepts chat: leave out responseFormat.",
    headers: aiHeaders,
    body: [
      { name: "mode", type: "string", required: true, description: "\"mentor\", or a tool mode for tool-specific chat." },
      { name: "message", type: "string", required: true, description: "The student's question (max 8,000 characters)." },
      { name: "history", type: "array", required: false, description: "Up to 6 turns of { role: \"user\" | \"model\", content }." },
      { name: "stream", type: "boolean", required: false, description: "Stream the answer as Server-Sent Events." },
    ],
    example: { mode: "mentor", message: "How do I choose a country?", history: [{ role: "user", content: "Where should I start?" }, { role: "model", content: "Start with your course, budget, and what you want after graduation." }] },
    response: { response: "The written answer to show in the chat.", mode: "mentor", requestId: "req_…" },
    prompts: ["Where should I start?", "How do I choose a country?", "What documents do I need?"],
  },
  {
    id: "sessions", group: "Embedding", title: "Create Session", method: "POST", path: "/api/v1/sessions", serverOnly: true,
    description: "Creates a 15-minute token that lets one of your signed-in users run the embedded tools on your site (/embed?token=…). Call it from your server; browser calls are refused.",
    headers: [keyHeader],
    body: [
      { name: "userId", type: "string", required: true, description: "Your id for the user (max 128)." },
      { name: "origin", type: "string", required: true, description: "The site the tools are embedded on. Must be on the key." },
    ],
    example: { userId: "user_123", origin: "https://www.example.com" },
    response: { token: "fa_sess_…", expiresAt: "2026-12-09T10:15:00.000Z", requestId: "req_…" },
  },
  {
    id: "guidance", group: "Students", title: "Request Guidance (contact form)", method: "POST", path: "/api/v1/guidance", serverOnly: true,
    description: "Sends a student's request to be contacted by a Future Atlas counsellor, the same as the \"Get guidance\" form on our site. Use it when your own UI has a contact or \"talk to a counsellor\" form. The request is tagged with your website so we know it came from you. Up to 60 a minute per key. Send it only with the student's consent to be contacted.",
    headers: [keyHeader],
    body: [
      { name: "firstName", type: "string", required: true, description: "Student's first name (max 255)." },
      { name: "lastName", type: "string", required: true, description: "Student's last name (max 255)." },
      { name: "email", type: "string", required: true, description: "Student's email address." },
      { name: "phone", type: "string", required: true, description: "Mobile number with country code, e.g. +91 98765 43210 (max 20)." },
      { name: "educationLevel", type: "string", required: true, description: "One of: School, College, Undergraduate, Postgraduate, Other." },
      { name: "school", type: "string", required: true, description: "Current school, college or university (max 255)." },
      { name: "country", type: "string", required: false, description: "Country they want to study in." },
      { name: "university", type: "string", required: false, description: "University they're interested in." },
      { name: "course", type: "string", required: false, description: "Course or subject they want to study." },
      { name: "referrer", type: "string", required: false, description: "URL of the page the student was on. Defaults to your key's first website." },
    ],
    example: { firstName: "Asha", lastName: "Menon", email: "asha@example.com", phone: "+91 98765 43210", educationLevel: "Undergraduate", school: "St. Xavier's College", country: "Germany", course: "Computer Science" },
    response: { ok: true, requestId: "req_…" },
  },
  {
    id: "health", group: "System", title: "Health Check", method: "GET", path: "/api/v1/health",
    description: "Readiness check that doesn't call the AI. Returns 200 with status \"ready\", or 503 with \"degraded\" while the service is having problems. Useful for your own uptime monitoring.",
    headers: [], body: [], response: { status: "ready", requestId: "req_…" },
  },
  {
    id: "openapi", group: "System", title: "OpenAPI Spec", method: "GET", path: "/api/v1/openapi",
    description: "The machine-readable OpenAPI 3.1 document for this API. Import it into Postman or a code generator.",
    headers: [], body: [], response: { openapi: "3.1.0", info: { title: "Future Atlas client API" }, paths: {} },
  },
];

export const ERRORS: [string, string][] = [
  ["FA_AUTH_REQUIRED · 401", "The X-API-Key header is missing."],
  ["FA_INVALID_API_KEY · 401", "The key is wrong or revoked."],
  ["FA_API_KEY_EXPIRED · 401", "The key has passed its expiry date."],
  ["FA_ORIGIN_FORBIDDEN · 403", "Called from a browser on a site that isn't on the key."],
  ["FA_RATE_LIMIT · 429", "Too many requests this minute. Wait Retry-After seconds."],
  ["FA_USER_BUSY · 429", "This student already has a request running."],
  ["AI_BUSY · 503", "At full capacity. Retry after Retry-After seconds."],
  ["AI_PROVIDER_UNAVAILABLE · 503", "The AI service couldn't answer this time. Retry shortly."],
  ["FA_INVALID_USER · 400", "X-End-User-Id or userId is longer than 128 characters (or empty for sessions)."],
  ["FA_SERVER_ONLY · 403", "POST /api/v1/sessions was called from a browser. Call it from your server."],
  ["FA_SESSION_EXPIRED · 401", "An embed session token expired or is invalid. Fetch a new one from your server."],
  ["INVALID_REQUEST · 400", "mode or message is missing or too long."],
  ["FA_INVALID_GUIDANCE · 400", "A required contact field is missing, the email is invalid, or educationLevel isn't one of the listed values."],
  ["GUIDANCE_UNAVAILABLE · 503", "The contact request couldn't be delivered. Retry shortly."],
];
