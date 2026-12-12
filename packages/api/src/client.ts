import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

// createClient() throws synchronously on an empty/invalid URL, which would
// crash the whole render tree at import time before any screen (even the
// login screen) gets a chance to render. Fall back to a placeholder so the
// client always constructs; unset real env vars just means every request
// fails at call time instead, which callers already handle as a normal
// query/mutation error.
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

if (!process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY) {
  // eslint-disable-next-line no-console
  console.warn(
    "[api] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY are not set — " +
      "Supabase calls will fail until they are configured in .env.",
  );
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Without a storage adapter supabase-js keeps the session in memory on
    // React Native: everyone was signed out on every cold start, and the
    // PKCE code verifier was lost if Android killed the app while the
    // Google browser tab was open (exchangeCodeForSession then fails).
    // On web supabase-js uses localStorage itself, and AsyncStorage's web
    // shim touches `window`, which crashes the static (server-side) render.
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    // React Native has no URL bar to read a session from.
    detectSessionInUrl: false,
    persistSession: true,
    autoRefreshToken: true,
    // PKCE (rather than the implicit flow) hands back the OAuth result as a
    // `?code=...` query param instead of a `#access_token=...` URL fragment,
    // which is what signInWithGoogle (see queries/auth.ts) expects to parse
    // out of the redirect it gets back from expo-web-browser.
    flowType: "pkce",
  },
});

/**
 * The current access token, mirrored into a plain variable.
 *
 * supabase.auth.getSession() is async, but building an <Image> source URL
 * happens during render — see getDarshanImageSource(), which needs the token
 * to address the `darshan-image` edge function. onAuthStateChange fires on
 * sign-in, sign-out and every silent refresh (autoRefreshToken above), so
 * this stays current without anyone polling for it.
 */
let currentAccessToken: string | null = null;

supabase.auth.getSession().then(({ data }) => {
  currentAccessToken = data.session?.access_token ?? null;
});

supabase.auth.onAuthStateChange((_event, session) => {
  currentAccessToken = session?.access_token ?? null;
});

// Supabase's React Native guidance: only refresh tokens while the app is in
// the foreground, so a backgrounded app doesn't burn requests (and a
// returning one refreshes straight away).
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

export function getAccessTokenSync(): string | null {
  return currentAccessToken;
}

/**
 * Absolute URL of a deployed edge function. Derived from the project URL
 * rather than configured separately, so there is one thing to point at a
 * different environment.
 */
export function functionUrl(name: string): string {
  return `${supabaseUrl}/functions/v1/${name}`;
}
