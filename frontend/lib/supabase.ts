import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

function browserSupabase() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase runtime configuration is missing.");
    client = createClient(url, key, {
      // Stay signed in across reloads; AdminGate signs out after 24 hours without activity.
      auth: { persistSession: true, autoRefreshToken: true },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          headers.set("apikey", key);
          if (key.startsWith("sb_") && headers.get("authorization") === `Bearer ${key}`) headers.delete("authorization");
          return fetch(input, { ...init, headers });
        },
      },
    });
  }
  return client;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const instance = browserSupabase();
    const value = instance[property as keyof SupabaseClient];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
