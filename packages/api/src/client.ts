import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

// createClient() throws synchronously on an empty/invalid URL, which would
// crash the whole render tree at import time before any screen (even the
// login screen) gets a chance to render. Fall back to a placeholder so the
// client always constructs; unset real env vars just means every request
// fails at call time instead, which callers already handle as a normal
// query/mutation error.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

if (!process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) {
  // eslint-disable-next-line no-console
  console.warn(
    "[api] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are not set — " +
      "Supabase calls will fail until they are configured in .env.",
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // PKCE (rather than the implicit flow) hands back the OAuth result as a
    // `?code=...` query param instead of a `#access_token=...` URL fragment,
    // which is what signInWithGoogle (see queries/auth.ts) expects to parse
    // out of the redirect it gets back from expo-web-browser.
    flowType: "pkce",
  },
});
