/**
 * Reading the link in a password-reset email. Pure, so it can be unit tested.
 *
 * Supabase can send the person back to the app in three shapes, depending on
 * how the project is set up:
 *   allward://reset-password#access_token=…&refresh_token=…&type=recovery   (implicit flow, the default)
 *   allward://reset-password?code=…                                          (PKCE flow)
 *   allward://reset-password?token_hash=…&type=recovery                      (custom email template)
 * and when the link has expired or was already used:
 *   allward://reset-password#error=access_denied&error_code=otp_expired&error_description=…
 */

export type AuthLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'code'; code: string }
  | { kind: 'tokenHash'; tokenHash: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

export const EXPIRED_LINK_MESSAGE = 'This reset link has expired or was already used. Ask for a new one below.';

/** Query and fragment parameters together (the fragment wins). */
export function linkParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const read = (part: string) => {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const i = pair.indexOf('=');
      const key = i < 0 ? pair : pair.slice(0, i);
      const raw = i < 0 ? '' : pair.slice(i + 1);
      try {
        out[decodeURIComponent(key)] = decodeURIComponent(raw.replace(/\+/g, ' '));
      } catch {
        // A badly encoded value is ignored rather than breaking the whole link.
      }
    }
  };
  const hashAt = url.indexOf('#');
  const beforeHash = hashAt < 0 ? url : url.slice(0, hashAt);
  const q = beforeHash.indexOf('?');
  if (q >= 0) read(beforeHash.slice(q + 1));
  if (hashAt >= 0) read(url.slice(hashAt + 1));
  return out;
}

export function parseAuthLink(url: string | null | undefined): AuthLink {
  if (!url) return { kind: 'none' };
  const p = linkParams(url);
  if (p.error || p.error_code) {
    const expired = p.error_code === 'otp_expired' || /expired|invalid/i.test(p.error_description ?? '');
    return { kind: 'error', message: expired ? EXPIRED_LINK_MESSAGE : 'This reset link didn’t work. Ask for a new one below.' };
  }
  // Only recovery links are handled here; a sign-up confirmation is not a password reset.
  if (p.type && p.type !== 'recovery') return { kind: 'none' };
  if (p.access_token && p.refresh_token) return { kind: 'tokens', accessToken: p.access_token, refreshToken: p.refresh_token };
  if (p.token_hash) return { kind: 'tokenHash', tokenHash: p.token_hash };
  if (p.code) return { kind: 'code', code: p.code };
  return { kind: 'none' };
}

/** The code in the email (6 digits by default; Supabase allows up to 10). */
export function normaliseResetCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, 10);
}

export function validateResetCode(code: string): string | null {
  const c = normaliseResetCode(code);
  if (!c) return 'Enter the code from the email.';
  if (c.length < 6) return 'The code is at least 6 digits.';
  return null;
}

export function validateNewPassword(password: string, confirm: string, check: (pw: string) => string | null): { password: string | null; confirm: string | null } {
  const p = check(password);
  return { password: p, confirm: p ? null : password === confirm ? null : 'The two passwords don’t match.' };
}
