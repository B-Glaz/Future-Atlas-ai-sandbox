import { createAdminSupabase } from "@/lib/supabase";

/** Student contact requests ("Get guidance"), from the website form and from partners via the API. */
const ZOHO_RECORDS_URL = "https://forms.zohopublic.in/onewindow/form/StudyAbroadApplicationForm/formperma/jGJIp30LCf30UXhfAyzC82bep7S1ZSGZNrIfqN28bJ4/records";
export const EDUCATION_LEVELS = ["School", "College", "Undergraduate", "Postgraduate", "Other"] as const;
export const GUIDANCE_INVALID = "Enter your name, email, mobile number, education level, and school.";

export type Guidance = {
  firstName: string; lastName: string; email: string; phone: string; educationLevel: string; school: string;
  country: string; university: string; course: string; referrer: string;
};

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** Validates and trims a submission. Returns null when a required field is missing or malformed. */
export function parseGuidance(body: unknown): Guidance | null {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const referrer = text(b.referrer, 1800);
  const g: Guidance = {
    firstName: text(b.firstName, 255), lastName: text(b.lastName, 255), email: text(b.email, 255),
    phone: text(b.phone, 20), educationLevel: text(b.educationLevel, 40), school: text(b.school, 255),
    country: text(b.country, 255), university: text(b.university, 255), course: text(b.course, 255),
    referrer: /^https?:\/\//i.test(referrer) ? referrer : "",
  };
  const valid = g.firstName && g.lastName && g.phone && g.school
    && (EDUCATION_LEVELS as readonly string[]).includes(g.educationLevel)
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email);
  return valid ? g : null;
}

/** Sends to the Zoho form; if Zoho fails, keeps a copy so the lead is not lost. */
export async function submitGuidance(g: Guidance): Promise<{ ok: true } | { ok: false; saved: boolean }> {
  const record: Record<string, unknown> = {
    Name: { Name_First: g.firstName, Name_Last: g.lastName },
    Email: g.email, PhoneNumber: g.phone, Dropdown: g.educationLevel,
    SingleLine: g.school, SingleLine1: g.country, SingleLine2: g.university, SingleLine3: g.course,
  };
  if (g.referrer) record.REFERRER_NAME = g.referrer;

  try {
    const zoho = await fetch(ZOHO_RECORDS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/zoho.forms-v1+json" },
      body: JSON.stringify(record),
      signal: AbortSignal.timeout(12_000),
    });
    if (zoho.ok) return { ok: true };
  } catch {
    // fall through to the backup copy
  }

  const { error } = await createAdminSupabase().from("future_atlas_guidance_submissions").insert({
    first_name: g.firstName, last_name: g.lastName, email: g.email, phone: g.phone, education_level: g.educationLevel,
    school: g.school, country: g.country, university: g.university, course: g.course,
  });
  return { ok: false, saved: !error };
}
