/**
 * ALLWARD AI — pure helpers for the chat screen. The matching server rules
 * live in supabase/functions/_shared/ai-core.ts (a test keeps them in step).
 */
import type { DateKey } from '@/utilities/dates';
import type { StoredProposal } from './proposals';

/** Same limits the server enforces. */
export const AI_MAX_MESSAGE_CHARS = 2000;
export const AI_MAX_HISTORY = 12;
/** Messages kept on the phone for the current chat. */
export const AI_MAX_STORED = 100;

export type AiRole = 'user' | 'assistant';

export interface AiMessage {
  id: string;
  role: AiRole;
  text: string;
  at: string;
  /** Set on a person's message that didn't get an answer. */
  failed?: boolean;
  /** The reply hit its length limit. */
  truncated?: boolean;
  /** Things ALLWARD AI suggested adding. Only added if the person taps Add. */
  proposals?: StoredProposal[];
}

export interface AiQuota {
  used: number;
  limit: number;
  /** UTC day the numbers are for (the allowance resets at UTC midnight). */
  day: DateKey;
}

export type AiErrorCode =
  | 'not_signed_in'
  | 'unavailable'
  | 'offline'
  | 'daily_limit'
  | 'ai_not_configured'
  | 'ai_busy'
  | 'refused'
  | 'message_too_long'
  | 'empty_message'
  | 'no_material'
  | 'material_too_long'
  | 'material_unreadable'
  | 'file_too_large'
  | 'file_type'
  | 'failed';

/** What the person is told for each problem. Never blames them for a server fault. */
export function aiErrorMessage(code: AiErrorCode, resetLabel?: string): string {
  switch (code) {
    case 'not_signed_in':
      return 'Sign in to use ALLWARD AI.';
    case 'unavailable':
      return 'ALLWARD AI works in the phone app. This preview can’t connect to ALLWARD’s servers.';
    case 'offline':
      return 'Couldn’t reach ALLWARD. Check your connection and try again.';
    case 'daily_limit':
      return `You’ve used today’s AI messages.${resetLabel ? ` You’ll get more ${resetLabel}.` : ''}`;
    case 'ai_not_configured':
      return 'ALLWARD AI isn’t switched on yet. Nothing was sent to the AI and no message was used.';
    case 'ai_busy':
      return 'ALLWARD AI is busy right now. Try again in a minute. No message was used.';
    case 'refused':
      return 'ALLWARD AI can’t help with that one. Try asking in a different way. No message was used.';
    case 'message_too_long':
      return `That message is too long. Keep it under ${AI_MAX_MESSAGE_CHARS} characters.`;
    case 'empty_message':
      return 'Type a message first.';
    case 'no_material':
      return 'Add some notes, a PDF or a photo first.';
    case 'material_too_long':
      return 'That’s too much for one go. Try a shorter document or split it into chapters. No message was used.';
    case 'material_unreadable':
      return 'ALLWARD AI couldn’t open that file. If it’s password-protected or scanned badly, try a photo or paste the text. No message was used.';
    case 'file_too_large':
      return 'That file is over 4 MB. Try a smaller one or split it. No message was used.';
    case 'file_type':
      return 'That file type isn’t supported. Use a PDF, a photo (JPEG or PNG) or paste the text.';
    default:
      return 'Something went wrong. Try again. No message was used.';
  }
}

/** Maps a server error string to a code the screen understands. */
export function toAiErrorCode(serverError: unknown, status?: number): AiErrorCode {
  const known: AiErrorCode[] = [
    'not_signed_in', 'daily_limit', 'ai_not_configured', 'ai_busy', 'refused', 'message_too_long', 'empty_message',
    'no_material', 'material_too_long', 'material_unreadable', 'file_too_large', 'file_type',
  ];
  if (typeof serverError === 'string' && (known as string[]).includes(serverError)) return serverError as AiErrorCode;
  if (status === 401) return 'not_signed_in';
  if (status === 429) return 'daily_limit';
  if (status === 413) return 'material_too_long';
  return 'failed';
}

/** The UTC day for a moment, as YYYY-MM-DD. */
export function utcDay(now: Date): DateKey {
  return now.toISOString().slice(0, 10);
}

/** Next UTC midnight: when the daily allowance resets. */
export function nextResetAt(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/** "at 11:00 am" or "tomorrow at 12:00 am", in the phone's own time. */
export function resetLabel(now: Date): string {
  const at = nextResetAt(now);
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const sameDay = at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate();
  return sameDay ? `at ${time}` : `tomorrow at ${time}`;
}

/** Messages left today, or null when unknown (or when the numbers are from an earlier UTC day). */
export function remaining(quota: AiQuota | null, now: Date): number | null {
  if (!quota) return null;
  if (quota.day !== utcDay(now)) return quota.limit;
  return Math.max(0, quota.limit - quota.used);
}

/** The conversation to send: answered turns plus the new message, newest last. */
export function historyToSend(messages: AiMessage[], next: string): { role: AiRole; content: string }[] {
  const answered = messages.filter((m) => !m.failed && m.text.trim());
  const turns = answered.map((m) => ({ role: m.role, content: m.text }));
  turns.push({ role: 'user', content: next });
  return turns.slice(-AI_MAX_HISTORY);
}

/** "Thursday 17 December 2026, 2:05 pm" for the AI's sense of time. */
export function localTimeLabel(now: Date): string {
  const date = now.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = now.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' });
  return `${date}, ${time}`;
}

/** Quick starts on an empty chat; each only needs features the person might use. */
export const QUICK_PROMPTS: { label: string; prompt: string }[] = [
  { label: 'Plan my day', prompt: 'Plan the rest of my day around what I already have on. Keep it realistic.' },
  { label: 'Study plan', prompt: 'Help me make a study plan for my upcoming assessments.' },
  { label: 'Weekly check-in', prompt: 'How did my week go? What went well and what should I adjust?' },
  { label: 'Training advice', prompt: 'Based on my recent training and recovery, what should I do today?' },
  { label: 'Find free time', prompt: 'When am I free this week? Suggest a good time for a 1-hour study block each day.' },
  { label: 'Build a habit', prompt: 'Suggest one small daily habit that would help my goals, and how to make it stick.' },
];
