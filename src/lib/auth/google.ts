import { safeNextPath } from "./routes";

// Sign in with Google (docs/superpowers/specs/2026-11-26-google-signin-design.md). Pure: the client button and the
// /auth/callback/google route both import it.

/** Where the button keeps ?next= while the user is at Google (the redirect URL itself stays query-free). */
export const OAUTH_NEXT_COOKIE = "gc_oauth_next";
export const OAUTH_NEXT_MAX_AGE = 600;
export const GOOGLE_CALLBACK_PATH = "/auth/callback/google";

/** NEXT_PUBLIC_GOOGLE_AUTH turns the buttons on only when it is exactly "on" (otherwise the placeholder stays). */
export function isGoogleAuthEnabled(flag: string | undefined): boolean {
  return flag === "on";
}

/**
 * True for Supabase's code for an Auth-banned user (suspending a student also bans them in Auth), whether it comes
 * back on the callback query (?error_code=) or from the code exchange.
 */
export function isBanError(code: string | null | undefined): boolean {
  return code === "user_banned";
}

/**
 * True when the account can sign in with Google (Auth app_metadata.providers lists "google"). Such an account may
 * have no password yet; the profile forms then point to forgot-password (final review M6).
 */
export function usesGoogleSignIn(appMetadata: Record<string, unknown> | null | undefined): boolean {
  const providers = appMetadata?.providers;
  return Array.isArray(providers) && providers.includes("google");
}

/**
 * Where /auth/callback/google sends the user: the same rules as password sign-in. A suspension wins even when
 * Supabase refused the sign-in before any session existed (a banned user), so the user sees why.
 */
export function googleCallbackTarget(input: { exchanged: boolean; suspended: boolean; next: string | undefined }): string {
  if (input.suspended) return "/login?error=suspended";
  if (!input.exchanged) return "/login?error=google";
  return safeNextPath(input.next);
}
