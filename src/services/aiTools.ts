/**
 * ALLWARD AI tools — talks to the `ai-tools` Edge Function: study material,
 * marking, food photo estimates and the weekly review. Each use takes one
 * message from the daily allowance (given back if it fails).
 *
 * Documents and photos are sent for that one request and not kept by ALLWARD's
 * servers. The answer is checked again on the phone with the same rules the
 * server uses, so a malformed answer is never shown.
 */
import { readToolOutput, type ToolOutput, type ToolTask } from '../../supabase/functions/_shared/ai-tools-core.ts';
import { toAiErrorCode, utcDay, type AiErrorCode, type AiQuota } from '@/features/ai/logic';
import { useAi, useSession } from '@/state';
import { AI_AVAILABLE } from './ai';
import { getSupabase } from './supabase';

export type { ToolOutput, ToolTask };

export interface ToolCall {
  task: ToolTask;
  text?: string;
  file?: { mediaType: string; data: string } | null;
  subject?: string;
  count?: number;
  topics?: string[];
  question?: string;
  guide?: string;
  marks?: number;
  answer?: string;
  note?: string;
  context?: string;
  localTime?: string;
}

export type ToolResult<T extends ToolTask = ToolTask> =
  | { ok: true; output: Extract<ToolOutput, { task: T }>; truncated: boolean }
  | { ok: false; code: AiErrorCode };

function quotaFrom(body: unknown, now: Date): AiQuota | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as { used?: unknown; limit?: unknown };
  if (typeof b.used !== 'number' || typeof b.limit !== 'number') return null;
  return { used: Math.max(0, b.used), limit: b.limit, day: utcDay(now) };
}

/** Runs one tool. Never throws: problems come back as a code. */
export async function runAiTool<T extends ToolTask>(call: ToolCall & { task: T }, now: Date = new Date()): Promise<ToolResult<T>> {
  if (!AI_AVAILABLE) return { ok: false, code: 'unavailable' };
  if (useSession.getState().status !== 'signedIn') return { ok: false, code: 'not_signed_in' };
  if (!useAi.getState().consentAt) return { ok: false, code: 'unavailable' };
  try {
    const { data, error } = await getSupabase().functions.invoke('ai-tools', { method: 'POST', body: call });
    if (!error) {
      const q = quotaFrom(data, now);
      if (q) useAi.getState().setQuota(q);
      const d = data as { task?: unknown; result?: unknown; truncated?: unknown };
      const output = d?.task === call.task ? readToolOutput(call.task, d.result, { marks: call.marks ?? 0, count: call.count ?? 0 }) : null;
      if (!output) return { ok: false, code: 'failed' };
      return { ok: true, output: output as Extract<ToolOutput, { task: T }>, truncated: d.truncated === true };
    }
    const res = (error as { context?: unknown }).context;
    if (res && typeof (res as Response).json === 'function') {
      const status = (res as Response).status;
      const payload = await (res as Response).json().catch(() => null);
      const q = quotaFrom(payload, now);
      if (q) useAi.getState().setQuota(q);
      return { ok: false, code: toAiErrorCode((payload as { error?: unknown } | null)?.error, status) };
    }
    return { ok: false, code: error.name === 'FunctionsFetchError' ? 'offline' : 'failed' };
  } catch {
    return { ok: false, code: 'offline' };
  }
}
