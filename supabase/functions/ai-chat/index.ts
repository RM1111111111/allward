// ALLWARD — ai-chat Edge Function (ALLWARD AI)
//
// The app sends the conversation plus a short summary of the data the person
// allowed AI to read. This function checks the request, takes one message
// from the person's daily allowance, asks the AI model, and returns its reply
// together with any suggestions ("proposals") the person can choose to add.
//
// Security and privacy:
// * Only a signed-in user reaches the handler (`auth: 'user'` plus verify_jwt),
//   and usage is always charged to the id in the verified token.
// * The AI provider's key (ANTHROPIC_API_KEY) is a Supabase secret. It never
//   leaves the server and is never sent to the app.
// * Messages and data are passed to the AI provider for this one request and
//   are not stored by ALLWARD. Only counts (messages and tokens per day) are
//   recorded. Nothing the person wrote is logged.
// * The AI can't write anything. Its suggestions come back in a fixed JSON
//   shape, are checked here, checked again on the phone, and only added if the
//   person taps to add them.
//
// Settings (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY  required. Without it the function answers 503 ai_not_configured.
//   AI_PROVIDER        optional, default "anthropic" (the only provider built so far).
//   AI_MODEL           optional, default "claude-haiku-5-5".
//   AI_EFFORT          optional, "low" (default) | "medium" | "high".
import { withSupabase } from 'npm:@supabase/server@1.10.0';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT, buildProviderMessages, readReply, validateChatRequest } from '../_shared/ai-core.ts';
import { CHAT_OUTPUT_SCHEMA } from '../_shared/ai-proposals.ts';
import { claude, MODEL, withAllowance } from '../_shared/claude.ts';

const EFFORT_SETTING = Deno.env.get('AI_EFFORT');
const EFFORT: 'low' | 'medium' | 'high' =
  EFFORT_SETTING === 'medium' || EFFORT_SETTING === 'high' ? EFFORT_SETTING : 'low';

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'method_not_allowed' }, { status: 405 });
    const userId = ctx.userClaims?.id;
    if (!userId) return Response.json({ error: 'not_signed_in' }, { status: 401 });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: 'invalid_request' }, { status: 400 });
    }
    const checked = validateChatRequest(body);
    if (!checked.ok) return Response.json({ error: checked.error }, { status: 400 });

    const anthropic = claude();
    if (!anthropic) {
      console.error('ai-chat: AI provider not configured');
      return Response.json({ error: 'ai_not_configured' }, { status: 503 });
    }

    return withAllowance(ctx.supabaseAdmin, userId, 'ai-chat', async () => {
      const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: MAX_OUTPUT_TOKENS,
        system: SYSTEM_PROMPT,
        output_config: { effort: EFFORT, format: { type: 'json_schema', schema: CHAT_OUTPUT_SCHEMA } },
        messages: buildProviderMessages(checked.value),
      });
      const usage = { input: response.usage.input_tokens, output: response.usage.output_tokens };
      const reply = readReply(response.content, response.stop_reason);
      // A refusal or empty reply doesn't use up the person's message.
      if (!reply.ok) return { ok: false, status: 422, error: reply.error, ...usage };
      return { ok: true, body: { reply: reply.text, truncated: reply.truncated, proposals: reply.proposals }, ...usage };
    });
  }),
};
