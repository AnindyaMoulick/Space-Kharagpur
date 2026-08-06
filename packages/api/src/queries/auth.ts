import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../client";
import type { DevoteeGender } from "../types";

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
 * signInWithOAuth() on its own just returns a URL — it doesn't open
 * anything, which is why this used to silently do nothing on native (no
 * browser, no account picker). We have to open that URL ourselves in an
 * in-app browser tab, wait for Google to redirect back to `redirectTo`, then
 * exchange the `?code=` it hands back for a real Supabase session.
 */
export async function signInWithGoogle() {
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

  const { queryParams } = Linking.parse(result.url);
  const code = queryParams?.code;
  if (typeof code !== "string") {
    throw new Error("Google sign-in didn't return an authorization code.");
  }

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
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
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
