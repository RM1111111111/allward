/**
 * Authentication boundary. Screens call these functions and never talk to
 * Supabase Auth directly.
 *
 * Accounts are email + password for now. Sign in with Apple and Google come
 * next (Apple's is required on the App Store once any other sign-in exists).
 */
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import { friendlyError } from '@/features/account/errors';
import { EXPIRED_LINK_MESSAGE, normaliseResetCode, type AuthLink } from '@/features/account/resetLink';
import { usePreferences, useSession } from '@/state';
import { useCloud } from '@/state/cloud';
import { getSupabase } from './supabase';

/** False only in the web preview, which can't reach the server. */
export const CLOUD_AUTH_CONFIGURED = CLOUD_UNAVAILABLE_REASON === null;

export class AuthNotConfiguredError extends Error {
  constructor() {
    super(CLOUD_UNAVAILABLE_REASON ?? 'Accounts aren’t available in this build.');
  }
}

export const TOO_YOUNG_MESSAGE = 'You need to be 13 or older to create an ALLWARD account. You can still use ALLWARD on this phone without one.';

/** An error whose message is ready to show to the person. */
export class FriendlyError extends Error {}

function ensureAvailable() {
  if (!CLOUD_AUTH_CONFIGURED) throw new AuthNotConfiguredError();
}

export function validateEmail(email: string): string | null {
  if (!email.trim()) return 'Enter your email address.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'That email address doesn’t look right.';
  return null;
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use a mix of letters and numbers.';
  return null;
}

/** Marks the local profile as linked to (or unlinked from) a cloud account. */
function syncProfile(email: string | null) {
  const prefs = usePreferences.getState();
  const p = prefs.profile;
  if (!p) return;
  if (email) prefs.setProfile({ ...p, accountType: 'cloud', email });
  else if (p.accountType === 'cloud') prefs.setProfile({ ...p, accountType: 'device', email: null });
}

export async function signInWithEmail(email: string, password: string): Promise<{ userId: string; email: string | null }> {
  ensureAvailable();
  const { data, error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) throw new FriendlyError(friendlyError(error));
  const mail = data.user.email ?? email.trim();
  useSession.getState().setSignedIn(data.user.id, mail);
  syncProfile(mail);
  return { userId: data.user.id, email: mail };
}

/**
 * Creates an account. New accounts must confirm their email before they can
 * sign in, so this usually returns `needsConfirmation: true`.
 */
export async function signUpWithEmail(email: string, password: string, displayName: string | undefined, birthYear: number): Promise<{ needsConfirmation: boolean }> {
  ensureAvailable();
  const meta: Record<string, string | number> = { birth_year: birthYear };
  if (displayName?.trim()) meta.display_name = displayName.trim().slice(0, 40);
  const { data, error } = await getSupabase().auth.signUp({ email: email.trim(), password, options: { data: meta } });
  // The server refuses anyone under the minimum age (see the groups migration).
  // Supabase Auth reports any sign-up the database refuses as "Database error
  // saving new user"; the only rule there that refuses one is the age check.
  if (error && /too_young|database error saving new user/i.test(error.message ?? '')) throw new FriendlyError(TOO_YOUNG_MESSAGE);
  if (error) throw new FriendlyError(friendlyError(error));
  // Supabase hides whether an email is taken: an existing address comes back
  // as a user with no identities.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new FriendlyError(friendlyError({ code: 'user_already_exists' }));
  }
  if (data.session && data.user) {
    useSession.getState().setSignedIn(data.user.id, data.user.email ?? email.trim());
    syncProfile(data.user.email ?? email.trim());
    return { needsConfirmation: false };
  }
  return { needsConfirmation: true };
}

// ───────────── password reset ─────────────

/**
 * Sends a password-reset email. Supabase doesn't say whether the address has
 * an account, so the screen always answers the same way.
 * `redirectTo` is where the email's link opens: the app's reset screen.
 */
export async function sendPasswordReset(email: string, redirectTo: string): Promise<void> {
  ensureAvailable();
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw new FriendlyError(friendlyError(error));
}

/**
 * Opens the reset link from the email: it signs this phone in to that account
 * for the reset. Returns the account's email.
 */
export async function openRecoveryLink(link: Exclude<AuthLink, { kind: 'none' } | { kind: 'error' }>): Promise<string | null> {
  ensureAvailable();
  const auth = getSupabase().auth;
  const { data, error } =
    link.kind === 'tokens' ? await auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken })
    : link.kind === 'code' ? await auth.exchangeCodeForSession(link.code)
    : await auth.verifyOtp({ token_hash: link.tokenHash, type: 'recovery' });
  if (error || !data.user) throw new FriendlyError(error ? friendlyError(error) : EXPIRED_LINK_MESSAGE);
  return data.user.email ?? null;
}

/** The code in the reset email, for when the link was opened somewhere else. */
export async function verifyRecoveryCode(email: string, code: string): Promise<void> {
  ensureAvailable();
  const { data, error } = await getSupabase().auth.verifyOtp({ email: email.trim(), token: normaliseResetCode(code), type: 'recovery' });
  if (error || !data.user) throw new FriendlyError(friendlyError(error ?? { code: 'otp_expired' }));
}

/**
 * Saves the new password for the account this phone is signed in to (after a
 * reset link or code), then treats it like a normal sign-in.
 */
export async function setNewPassword(password: string): Promise<void> {
  ensureAvailable();
  const { data, error } = await getSupabase().auth.updateUser({ password });
  if (error || !data.user) throw new FriendlyError(friendlyError(error));
  const mail = data.user.email ?? null;
  useSession.getState().setSignedIn(data.user.id, mail);
  if (mail) syncProfile(mail);
}

/** Signs out on this device. Data on the device stays; backup stops. */
export async function signOut(): Promise<void> {
  if (CLOUD_AUTH_CONFIGURED) {
    await getSupabase().auth.signOut({ scope: 'local' }).catch(() => {});
  }
  useSession.getState().setSignedOut();
  useCloud.getState().unlink();
  syncProfile(null);
}

/**
 * Permanently deletes the account on ALLWARD's server, including every cloud
 * backup. The caller decides what happens to data on this device.
 */
export async function deleteAccount(): Promise<void> {
  ensureAvailable();
  const { error } = await getSupabase().functions.invoke('delete-account', { method: 'POST' });
  if (error) throw new FriendlyError(friendlyError(error));
  await signOut();
}

/**
 * Mirrors the stored Supabase session into `useSession` and keeps it current.
 * Returns an unsubscribe function.
 */
export function initSession(): () => void {
  if (!CLOUD_AUTH_CONFIGURED) {
    useSession.getState().setSignedOut();
    return () => {};
  }
  const supabase = getSupabase();
  supabase.auth
    .getSession()
    .then(({ data }) => {
      const u = data.session?.user;
      if (u) useSession.getState().setSignedIn(u.id, u.email ?? null);
      else useSession.getState().setSignedOut();
    })
    .catch(() => useSession.getState().setSignedOut());
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    const u = session?.user;
    if (u) useSession.getState().setSignedIn(u.id, u.email ?? null);
    else if (event === 'SIGNED_OUT') {
      useSession.getState().setSignedOut();
      useCloud.getState().unlink();
      syncProfile(null);
    }
  });
  return () => data.subscription.unsubscribe();
}
