import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase, supabaseAnonKey, supabaseUrl } from "../client";
import type { DevoteeGender } from "../types";
import { forgetThisDevicePushToken } from "./pushTokens";

// Lets the in-app browser tab close itself and hand control back to the app
// once Google redirects to our `redirectTo` URL. Per Expo's docs this is a
// no-op on native and only matters on web, but it's safe (and required
// there) to call unconditionally at module scope.
WebBrowser.maybeCompleteAuthSession();

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session);
      setIsLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  return { session, isLoading };
}

/**
 * Google sign-in goes through Supabase Auth in a browser tab (not the native
 * Google Sign-In / Credential Manager SDK), so no Android OAuth client or
 * SHA-1 fingerprint is involved. What it needs is server-side config:
 *   1. Supabase → Authentication → Sign In / Providers → Google enabled,
 *      with a Google Cloud "Web application" OAuth client ID and secret.
 *   2. That Google client's authorized redirect URI set to
 *      `<SUPABASE_URL>/auth/v1/callback`.
 *   3. Supabase → Authentication → URL Configuration → Redirect URLs
 *      containing this app's scheme (`space-kharagpur://**`).
 *
 * signInWithOAuth() on its own just returns a URL. We open it in an in-app
 * browser tab, wait for Supabase to redirect back to `redirectTo`, then
 * exchange the `?code=` it hands back for a session.
 */
export async function signInWithGoogle() {
  await assertGoogleProviderEnabled();

  const redirectTo = Linking.createURL("/");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Supabase did not return a Google sign-in URL.");

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") {
    // User backed out of the Google account picker/consent screen — not a
    // failure, just no session yet.
    return;
  }

  // On failure Supabase redirects back with error details instead of a
  // code, in the query string or the #fragment. Surface them verbatim.
  const params = redirectParams(result.url);
  if (params.error || params.error_description) {
    throw new Error(
      `Google sign-in failed (${params.error_code ?? params.error ?? "unknown"}): ` +
        `${params.error_description ?? "no description"}`,
    );
  }
  const code = params.code;
  if (!code) {
    throw new Error(
      `Google sign-in didn't return an authorization code. Check that ${redirectTo} ` +
        "matches an entry in Supabase → Authentication → URL Configuration → Redirect URLs.",
    );
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}

/**
 * When the Google provider is disabled, Supabase answers the sign-in URL
 * with a bare JSON error page inside the browser tab, which tells the user
 * nothing. Ask the auth server up front instead and fail with a clear message.
 */
async function assertGoogleProviderEnabled() {
  let enabled: boolean | undefined;
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    });
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    enabled = settings.external?.google;
  } catch {
    // Offline or settings unreachable: let the normal flow report it.
    return;
  }
  if (enabled === false) {
    throw new Error(
      "Google sign-in is not enabled on the server yet (Supabase → Authentication → " +
        "Sign In / Providers → Google). Use email sign-in for now.",
    );
  }
}

function redirectParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const hashAt = url.indexOf("#");
  const beforeHash = hashAt === -1 ? url : url.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : url.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf("?");
  const query = queryAt === -1 ? "" : beforeHash.slice(queryAt + 1);
  for (const part of [query, hash]) {
    new URLSearchParams(part).forEach((value, key) => {
      out[key] = value;
    });
  }
  return out;
}

/**
 * Fallback auth path that needs no external provider setup (Supabase's
 * email/password auth works out of the box). Useful for testing before
 * Google OAuth is configured — see signInWithGoogle for the primary path.
 *
 * name/gender ride along as auth user_metadata so fetchOrCreateDevotee (see
 * queries/devotees.ts) can seed the devotees row with them on first login —
 * that's the whole signup form in one step, no separate onboarding screen.
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  name: string,
  gender: DevoteeGender,
) {
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name, gender } },
  });
  if (error) throw error;
}

export async function signInWithEmail(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  // While still signed in: RLS only lets a devotee delete their own token.
  await forgetThisDevicePushToken();
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
