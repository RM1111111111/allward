/**
 * Authentication boundary. Cloud accounts (Supabase Auth) are not connected
 * yet. Screens call these functions; once Supabase is configured only this
 * file changes.
 */
export const CLOUD_AUTH_CONFIGURED = Boolean(process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);

export class AuthNotConfiguredError extends Error {
  constructor() {
    super('Cloud accounts are not connected yet. You can use ALLWARD on this device and link an account later.');
  }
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

export async function signInWithEmail(_email: string, _password: string): Promise<never> {
  // TODO(Phase 1b): supabase.auth.signInWithPassword once the project is created.
  throw new AuthNotConfiguredError();
}

export async function signUpWithEmail(_email: string, _password: string): Promise<never> {
  throw new AuthNotConfiguredError();
}
