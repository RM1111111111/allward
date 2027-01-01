/**
 * Turns errors from Supabase Auth, the database and server functions into
 * plain messages for people. Pure, so it can be unit tested.
 */
interface ErrorLike {
  name?: string;
  code?: string;
  status?: number;
  message?: string;
}

const BY_CODE: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match. Check them and try again.',
  email_not_confirmed: 'Please confirm your email first. Open the link we sent you, then sign in.',
  user_already_exists: 'There’s already an account with this email. Sign in instead.',
  email_exists: 'There’s already an account with this email. Sign in instead.',
  weak_password: 'Choose a stronger password: at least 8 characters with letters and numbers.',
  over_email_send_rate_limit: 'Too many emails were sent just now. Wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  email_address_not_authorized: 'ALLWARD can’t send email to this address yet. During testing, only the team’s own email addresses can create accounts.',
  email_address_invalid: 'That email address doesn’t look right.',
  signup_disabled: 'New accounts are paused right now. Please try again later.',
  user_banned: 'This account can’t sign in. Contact ALLWARD support.',
  session_not_found: 'You’ve been signed out. Please sign in again.',
  refresh_token_not_found: 'You’ve been signed out. Please sign in again.',
  same_password: 'That’s your current password. Choose a new one.',
  otp_expired: 'That code or link has expired or was already used. Ask for a new one.',
  reauthentication_needed: 'For your security, ask for a new reset email and try again.',
};

export const NETWORK_MESSAGE = 'Couldn’t reach ALLWARD. Check your internet connection and try again.';
export const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

export function friendlyError(err: unknown): string {
  if (!err) return GENERIC_MESSAGE;
  const e = err as ErrorLike;
  if (e.code && BY_CODE[e.code]) return BY_CODE[e.code];
  const msg = (e.message ?? '').toLowerCase();
  if (e.name === 'AuthRetryableFetchError' || e.name === 'FunctionsFetchError' || msg.includes('network request failed') || msg.includes('failed to fetch') || msg.includes('load failed')) {
    return NETWORK_MESSAGE;
  }
  if (msg.includes('invalid login credentials')) return BY_CODE.invalid_credentials;
  if (msg.includes('email not confirmed')) return BY_CODE.email_not_confirmed;
  if (msg.includes('already registered')) return BY_CODE.user_already_exists;
  if (msg.includes('token has expired') || msg.includes('otp has expired') || msg.includes('invalid otp')) return BY_CODE.otp_expired;
  if (msg.includes('should be different from the old password')) return BY_CODE.same_password;
  if (e.status === 429) return BY_CODE.over_request_rate_limit;
  if (e.status === 401 || e.code === 'PGRST301' || e.code === '42501') return BY_CODE.session_not_found;
  return GENERIC_MESSAGE;
}
