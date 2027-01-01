// ALLWARD AI — suggestions the person can add with one tap ("proposals").
//
// Pure code with no imports: used by the `ai-chat` Edge Function (Deno) and by
// the app (Jest tests and the phone, which checks everything again before it
// shows a card). The AI never writes anything itself. It returns proposals in
// this shape, the server drops anything malformed, and the phone only adds
// what the person approves, through the same store actions the person's own
// edits use.

export const MAX_PROPOSALS = 6;
const MAX_TITLE = 80;
const MAX_NOTE = 200;
const MAX_MILESTONES = 6;

export type ProposalPriority = 'low' | 'normal' | 'high';
export type ProposalCategory = 'school' | 'study' | 'training' | 'match' | 'gym' | 'work' | 'meal' | 'social' | 'personal' | 'other';
export type ProposalRoutine = 'morning' | 'afternoon' | 'evening' | 'anytime';

export const CATEGORIES: ProposalCategory[] = ['school', 'study', 'training', 'match', 'gym', 'work', 'meal', 'social', 'personal', 'other'];
const PRIORITIES: ProposalPriority[] = ['low', 'normal', 'high'];
const ROUTINES: ProposalRoutine[] = ['morning', 'afternoon', 'evening', 'anytime'];

export interface TaskProposal { kind: 'task'; title: string; date: string | null; estimateMin: number | null; priority: ProposalPriority }
/** start / end are minutes since midnight once cleaned (the AI writes "HH:MM"). */
export interface EventProposal { kind: 'event'; title: string; date: string; start: number; end: number; category: ProposalCategory }
/** days: 0 = Sunday … 6 = Saturday; empty = every day. reminder: minutes since midnight. */
export interface HabitProposal { kind: 'habit'; name: string; days: number[]; routine: ProposalRoutine; reminder: number | null }
export interface GoalProposal { kind: 'goal'; title: string; why: string | null; deadline: string | null; milestones: string[] }
export type Proposal = TaskProposal | EventProposal | HabitProposal | GoalProposal;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] });
const DATE = { type: 'string', description: 'YYYY-MM-DD' };
const TIME = { type: 'string', description: '24-hour HH:MM' };

/** JSON schema for one proposal (structured outputs: every object closed, every field required). */
export const PROPOSAL_SCHEMA = {
  anyOf: [
    {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['task'] },
        title: { type: 'string' },
        date: nullable(DATE),
        estimateMin: nullable({ type: 'integer' }),
        priority: { type: 'string', enum: PRIORITIES },
      },
      required: ['kind', 'title', 'date', 'estimateMin', 'priority'],
      additionalProperties: false,
    },
    {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['event'] },
        title: { type: 'string' },
        date: DATE,
        start: TIME,
        end: TIME,
        category: { type: 'string', enum: CATEGORIES },
      },
      required: ['kind', 'title', 'date', 'start', 'end', 'category'],
      additionalProperties: false,
    },
    {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['habit'] },
        name: { type: 'string' },
        days: { type: 'array', items: { type: 'integer' }, description: '0 = Sunday … 6 = Saturday. Empty for every day.' },
        routine: { type: 'string', enum: ROUTINES },
        reminder: nullable(TIME),
      },
      required: ['kind', 'name', 'days', 'routine', 'reminder'],
      additionalProperties: false,
    },
    {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['goal'] },
        title: { type: 'string' },
        why: nullable({ type: 'string' }),
        deadline: nullable(DATE),
        milestones: { type: 'array', items: { type: 'string' } },
      },
      required: ['kind', 'title', 'why', 'deadline', 'milestones'],
      additionalProperties: false,
    },
  ],
};

/** The chat's reply format: the answer to show, plus any suggestions. */
export const CHAT_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    proposals: { type: 'array', items: PROPOSAL_SCHEMA },
  },
  required: ['reply', 'proposals'],
  additionalProperties: false,
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = v.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

/** A real calendar date "YYYY-MM-DD", or null. */
export function cleanDate(v: unknown): string | null {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 2000 || y > 2100) return null;
  return v;
}

/**
 * "HH:MM" (as the AI writes it) or minutes since midnight (as the server sends
 * it on, once cleaned) → minutes since midnight, or null. "24:00" / 1440 is
 * allowed as an end time. Accepting both keeps cleaning safe to run twice.
 */
export function cleanTime(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= 1440 ? v : null;
  if (typeof v !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min !== 0)) return null;
  return h * 60 + min;
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** One proposal from the AI, checked and tidied; null if it can't be used. */
export function cleanProposal(raw: unknown): Proposal | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'task': {
      const title = text(raw.title, MAX_TITLE);
      if (!title) return null;
      const est = typeof raw.estimateMin === 'number' && Number.isFinite(raw.estimateMin) ? Math.round(raw.estimateMin) : null;
      return {
        kind: 'task',
        title,
        date: cleanDate(raw.date),
        estimateMin: est !== null && est >= 5 && est <= 600 ? est : null,
        priority: pick(raw.priority, PRIORITIES, 'normal'),
      };
    }
    case 'event': {
      const title = text(raw.title, MAX_TITLE);
      const date = cleanDate(raw.date);
      const start = cleanTime(raw.start);
      const end = cleanTime(raw.end);
      if (!title || !date || start === null || end === null || start >= 1440 || end <= start) return null;
      if (end - start < 5 || end - start > 12 * 60) return null;
      return { kind: 'event', title, date, start, end, category: pick(raw.category, CATEGORIES, 'other') };
    }
    case 'habit': {
      const name = text(raw.name, MAX_TITLE);
      if (!name) return null;
      const days = Array.isArray(raw.days)
        ? [...new Set(raw.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
        : [];
      const reminder = cleanTime(raw.reminder);
      return {
        kind: 'habit',
        name,
        days: days.length === 7 ? [] : days,
        routine: pick(raw.routine, ROUTINES, 'anytime'),
        reminder: reminder !== null && reminder < 1440 ? reminder : null,
      };
    }
    case 'goal': {
      const title = text(raw.title, MAX_TITLE);
      if (!title) return null;
      const milestones = Array.isArray(raw.milestones)
        ? raw.milestones.map((m) => text(m, MAX_TITLE)).filter((m): m is string => m !== null).slice(0, MAX_MILESTONES)
        : [];
      return { kind: 'goal', title, why: text(raw.why, MAX_NOTE), deadline: cleanDate(raw.deadline), milestones };
    }
    default:
      return null;
  }
}

/** All usable proposals, at most MAX_PROPOSALS, without exact repeats. */
export function cleanProposals(raw: unknown): Proposal[] {
  if (!Array.isArray(raw)) return [];
  const out: Proposal[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    const p = cleanProposal(r);
    if (!p) continue;
    const key = JSON.stringify(p).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length === MAX_PROPOSALS) break;
  }
  return out;
}
