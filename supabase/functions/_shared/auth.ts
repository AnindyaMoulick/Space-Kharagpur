// Caller identification for the darshan-drive-* functions.
//
// These functions are deployed with --no-verify-jwt so the image proxy can
// accept a token in the query string (a browser <img> can't send an
// Authorization header). That means the gateway does NOT check the caller for
// us — every function in this family must call requireDevotee() itself, and
// treat "no devotee" as 401. Nothing here trusts a client-sent user id.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.111.0";

export interface Devotee {
  id: string;
  name: string;
  is_admin: boolean;
}

/** Service-role client — bypasses RLS, so every query made with it must scope itself explicitly. */
export function serviceClient(): SupabaseClient {
  return createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );
}

/**
 * The access token on the request: the Authorization header normally, or a
 * `?token=` query param, which is the only option an <img> tag has. Both are
 * the same Supabase access token and are verified identically.
 */
export function accessTokenFrom(req: Request): string | null {
  const header = req.headers.get("Authorization");
  if (header?.startsWith("Bearer ")) return header.slice("Bearer ".length);
  return new URL(req.url).searchParams.get("token");
}

/**
 * Verifies the caller's Supabase session and loads their devotee row.
 * Returns null when the token is missing, expired, or belongs to no devotee —
 * callers turn that into a 401 rather than distinguishing the cases, which
 * would leak whether an account exists.
 */
export async function requireDevotee(req: Request, supabase: SupabaseClient): Promise<Devotee | null> {
  const token = accessTokenFrom(req);
  if (!token) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;

  const { data: devotee } = await supabase
    .from("devotees")
    .select("id, name, is_admin")
    .eq("id", data.user.id)
    .single();

  return devotee ?? null;
}

const ALLOWED_ORIGIN = Deno.env.get("APP_ALLOWED_ORIGIN") ?? "*";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
