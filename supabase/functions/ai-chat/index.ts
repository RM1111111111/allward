// ALLWARD — ai-chat Edge Function (ALLWARD AI)
//
// The app sends the conversation plus a short summary of the data the person
// allowed AI to read. This function checks the request, takes one message
// from the person's daily allowance, asks the AI model, and returns its reply.
//
// Security and privacy:
// * Only a signed-in user reaches the handler (`auth: 'user'` plus verify_jwt),
//   and usage is always charged to the id in the verified token.
// * The AI provider's key (ANTHROPIC_API_KEY) is a Supabase secret. It never
//   leaves the server and is never sent to the app.
// * Messages and data are passed to the AI provider for this one request and
//   are not stored by ALLWARD. Only counts (messages and tokens per day) are
//   recorded. Nothing the person wrote is logged.
//
// Settings (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY  required. Without it the function answers 503 ai_not_configured.
//   AI_PROVIDER        optional, default "anthropic" (the only provider built so far).
//   AI_MODEL           optional, default "claude-haiku-5-5".
//   AI_EFFORT          optional, "low" (default) | "medium" | "high".
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';
import { withSupabase } from 'npm:@supabase/server@1.10.0';
import {
  MAX_OUTPUT_TOKENS,
  SYSTEM_PROMPT,
  buildProviderMessages,
  readReply,
  validateChatRequest,
  type ChatRequest,
  type ReplyResult,
} from '../_shared/ai-core.ts';

const PROVIDER = Deno.env.get('AI_PROVIDER') ?? 'anthropic';
const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';
const EFFORT_SETTING = Deno.env.get('AI_EFFORT');
const EFFORT: 'low' | 'medium' | 'high' =
  EFFORT_SETTING === 'medium' || EFFORT_SETTING === 'high' ? EFFORT_SETTING : 'low';

interface ProviderResult { reply: ReplyResult; inputTokens: number; outputTokens: number }

class ProviderError extends Error {
  constructor(readonly code: 'ai_not_configured' | 'ai_busy' | 'ai_failed', message: string) { super(message); }
}

let anthropic: Anthropic | null = null;

/** Anthropic (Claude). Another provider would be a second function with the same shape. */
async function askAnthropic(req: ChatRequest, apiKey: string): Promise<ProviderResult> {
  anthropic ??= new Anthropic({ apiKey, timeout: 45_000, maxRetries: 1 });
  try {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: SYSTEM_PROMPT,
      output_config: { effort: EFFORT },
      messages: buildProviderMessages(req),
    });
    return {
      reply: readReply(response.content, response.stop_reason),
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
    };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new ProviderError('ai_not_configured', `provider rejected the key (${error.status})`);
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw new ProviderError('ai_busy', 'provider rate limit');
    }
    if (error instanceof Anthropic.APIError) {
      const busy = error.status === 529 || error.status === 503 || error.status === undefined;
      throw new ProviderError(busy ? 'ai_busy' : 'ai_failed', `provider error ${error.status ?? 'connection'}`);
    }
    throw new ProviderError('ai_failed', 'unexpected provider failure');
  }
}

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

    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    if (PROVIDER !== 'anthropic' || !apiKey) {
      console.error('ai-chat: AI provider not configured');
      return Response.json({ error: 'ai_not_configured' }, { status: 503 });
    }

    // Take one message from today's allowance (atomic; refuses at the limit).
    const { data: quotaRows, error: quotaError } = await ctx.supabaseAdmin.rpc('ai_consume', { p_user: userId });
    const quota = Array.isArray(quotaRows) ? quotaRows[0] : quotaRows;
    if (quotaError || !quota) {
      console.error('ai-chat: usage check failed:', quotaError?.message ?? 'no row');
      return Response.json({ error: 'ai_failed' }, { status: 500 });
    }
    const limit = { used: quota.used as number, limit: quota.daily_limit as number };
    if (!quota.allowed) return Response.json({ error: 'daily_limit', ...limit }, { status: 429 });

    const finish = async (ok: boolean, input: number, output: number) => {
      const { error } = await ctx.supabaseAdmin.rpc('ai_finish', { p_user: userId, p_ok: ok, p_input: input, p_output: output });
      if (error) console.error('ai-chat: usage update failed:', error.message);
    };

    try {
      const result = await askAnthropic(checked.value, apiKey);
      if (!result.reply.ok) {
        // A refusal or empty reply doesn't use up the person's message.
        await finish(false, result.inputTokens, result.outputTokens);
        return Response.json({ error: result.reply.error, used: limit.used - 1, limit: limit.limit }, { status: 422 });
      }
      await finish(true, result.inputTokens, result.outputTokens);
      return Response.json({ reply: result.reply.text, truncated: result.reply.truncated, ...limit });
    } catch (error) {
      await finish(false, 0, 0);
      const code = error instanceof ProviderError ? error.code : 'ai_failed';
      console.error('ai-chat:', code, error instanceof Error ? error.message : '');
      return Response.json({ error: code, used: limit.used - 1, limit: limit.limit }, { status: code === 'ai_busy' ? 503 : 502 });
    }
  }),
};
