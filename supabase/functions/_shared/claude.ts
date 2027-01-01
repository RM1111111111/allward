// ALLWARD AI — the Claude call and the daily allowance, shared by `ai-chat` and `ai-tools`.
// Deno only (it imports the Anthropic SDK). The key is a Supabase secret and never leaves the server.
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';

export const PROVIDER = Deno.env.get('AI_PROVIDER') ?? 'anthropic';
export const MODEL = Deno.env.get('AI_MODEL') ?? 'claude-haiku-5-5';

export class ProviderError extends Error {
  constructor(readonly code: 'ai_not_configured' | 'ai_busy' | 'ai_failed' | 'material_too_long', message: string) { super(message); }
}

let client: Anthropic | null = null;

/** The configured client, or null when no key is set. */
export function claude(): Anthropic | null {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (PROVIDER !== 'anthropic' || !apiKey) return null;
  client ??= new Anthropic({ apiKey, timeout: 90_000, maxRetries: 1 });
  return client;
}

/** Turns an SDK error into one of ALLWARD's codes (no provider details reach the app). */
export function providerError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new ProviderError('ai_not_configured', `provider rejected the key (${error.status})`);
  }
  if (error instanceof Anthropic.RateLimitError) return new ProviderError('ai_busy', 'provider rate limit');
  if (error instanceof Anthropic.BadRequestError) {
    // Most often a document Claude can't read (too many pages, encrypted PDF).
    return new ProviderError('material_too_long', `provider rejected the request (${error.status})`);
  }
  if (error instanceof Anthropic.APIError) {
    const busy = error.status === 529 || error.status === 503 || error.status === undefined;
    return new ProviderError(busy ? 'ai_busy' : 'ai_failed', `provider error ${error.status ?? 'connection'}`);
  }
  return new ProviderError('ai_failed', 'unexpected provider failure');
}

// deno-lint-ignore no-explicit-any
type Admin = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: { message: string } | null }> };

export interface Charged { used: number; limit: number }

/**
 * Takes one message from today's allowance, runs `work`, and settles the count:
 * a failed, refused or empty answer gives the message back. Returns the HTTP
 * response for the app. Nothing the person sent is logged.
 */
export async function withAllowance(
  admin: Admin,
  userId: string,
  label: string,
  work: () => Promise<{ ok: true; body: Record<string, unknown>; input: number; output: number } | { ok: false; status: number; error: string; input: number; output: number }>,
): Promise<Response> {
  const { data: rows, error: quotaError } = await admin.rpc('ai_consume', { p_user: userId });
  const quota = Array.isArray(rows) ? rows[0] : rows;
  if (quotaError || !quota) {
    console.error(`${label}: usage check failed:`, quotaError?.message ?? 'no row');
    return Response.json({ error: 'ai_failed' }, { status: 500 });
  }
  const limit: Charged = { used: quota.used as number, limit: quota.daily_limit as number };
  if (!quota.allowed) return Response.json({ error: 'daily_limit', ...limit }, { status: 429 });

  const finish = async (ok: boolean, input: number, output: number) => {
    const { error } = await admin.rpc('ai_finish', { p_user: userId, p_ok: ok, p_input: input, p_output: output });
    if (error) console.error(`${label}: usage update failed:`, error.message);
  };

  try {
    const result = await work();
    await finish(result.ok, result.input, result.output);
    if (!result.ok) return Response.json({ error: result.error, used: limit.used - 1, limit: limit.limit }, { status: result.status });
    return Response.json({ ...result.body, ...limit });
  } catch (error) {
    await finish(false, 0, 0);
    const e = providerError(error);
    console.error(`${label}:`, e.code, e.message);
    const status = e.code === 'ai_busy' ? 503 : e.code === 'material_too_long' ? 413 : 502;
    return Response.json({ error: e.code, used: limit.used - 1, limit: limit.limit }, { status });
  }
}
