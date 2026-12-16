/**
 * ALLWARD's Supabase project (Sydney).
 *
 * Both values are PUBLIC by design: every copy of the app carries them, and
 * they only let a client talk to the API. What a request may read or write is
 * decided by row-level security in the database (see supabase/migrations).
 * Secret keys never appear in the app or in this repository.
 *
 * Environment variables override them, for example to point a build at a
 * local Supabase stack.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://lpvujuwqcpfzigwdvidq.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Vs0TI3I2sQr536wZtzkuxw_Y-oXKLGB';

/**
 * The web preview runs inside a sandbox that blocks connections to other
 * servers, so accounts can't work there. The preview build sets this flag and
 * the app says so honestly instead of showing a sign-in that would fail.
 */
export const CLOUD_UNAVAILABLE_REASON: string | null =
  process.env.EXPO_PUBLIC_ALLWARD_PREVIEW === '1'
    ? 'This is the web preview, which can’t connect to ALLWARD’s servers. Accounts and backup work in the phone app.'
    : null;
