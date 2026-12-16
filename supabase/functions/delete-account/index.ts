// ALLWARD — delete-account Edge Function
//
// Permanently deletes the signed-in user's account. Every ALLWARD table
// references auth.users with ON DELETE CASCADE, so this one call also removes
// their profile, preferences, plan, records and cloud backups.
//
// Security: `auth: 'user'` (plus the platform's verify_jwt check) means only a
// valid signed-in session reaches the handler, and the account deleted is
// always the caller's own: the id comes from the verified token, never from
// the request body. The secret key used for the deletion is provided to the
// function by Supabase and never leaves the server.
import { withSupabase } from 'npm:@supabase/server@1.10.0';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') {
      return Response.json({ error: 'method_not_allowed' }, { status: 405 });
    }
    const userId = ctx.userClaims?.id;
    if (!userId) {
      return Response.json({ error: 'not_signed_in' }, { status: 401 });
    }
    const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) {
      console.error('delete-account failed:', error.message);
      return Response.json({ error: 'delete_failed' }, { status: 500 });
    }
    return Response.json({ deleted: true });
  }),
};
