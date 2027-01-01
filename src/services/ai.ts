/**
 * ALLWARD AI — talks to the `ai-chat` Edge Function.
 *
 * The phone builds a short summary from the features the person allowed (see
 * features/ai/context.ts) and sends it with the conversation. The server
 * holds the AI key, applies the daily allowance and returns the reply.
 */
import { buildAiContext, type AiContextInputs } from '@/features/ai/context';
import { storeProposals, type StoredProposal } from '@/features/ai/proposals';
import { uuid } from '@/utilities/id';
import { historyToSend, localTimeLabel, toAiErrorCode, utcDay, type AiErrorCode, type AiMessage, type AiQuota } from '@/features/ai/logic';
import { FEATURE_MAP } from '@/features/registry/features';
import { DEFAULT_CATEGORIES } from '@/features/finances/types';
import { allExercises } from '@/features/gym/logic';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import {
  useBusiness, useChallenges, useFinances, useFocus, useGoals, useGym, useHabits, useNutrition, usePlanner, usePreferences,
  useRecovery, useSession, useSleep, useSports, useStudy, useTrackers,
} from '@/state';
import { nowMinutes, todayKey } from '@/utilities/dates';
import { getSupabase } from './supabase';

export const AI_AVAILABLE = CLOUD_UNAVAILABLE_REASON === null;

/** Features that are enabled, readable by AI, and allowed by the person. */
export function allowedAiFeatures() {
  const prefs = usePreferences.getState();
  return prefs.enabledFeatures.filter((id) => FEATURE_MAP[id]?.aiReadable && prefs.aiPermissions[id]);
}

export function currentAiContextInputs(now: Date = new Date()): AiContextInputs {
  const prefs = usePreferences.getState();
  const habits = useHabits.getState();
  const planner = usePlanner.getState();
  const study = useStudy.getState();
  const gym = useGym.getState();
  const nutrition = useNutrition.getState();
  const sports = useSports.getState();
  const recovery = useRecovery.getState();
  const sleep = useSleep.getState();
  const finances = useFinances.getState();
  const business = useBusiness.getState();
  const trackers = useTrackers.getState();
  return {
    today: todayKey(now),
    nowMin: nowMinutes(now),
    allowed: allowedAiFeatures(),
    schedule: prefs.schedule,
    habits: habits.habits,
    completions: habits.completions,
    goals: useGoals.getState().goals,
    events: planner.events,
    tasks: planner.tasks,
    subjects: study.subjects,
    studySessions: study.sessions,
    assessments: study.assessments,
    focusSessions: useFocus.getState().sessions,
    workouts: gym.workouts,
    exercises: allExercises(gym.customExercises),
    weightUnit: gym.unit,
    foodLogs: nutrition.logs,
    water: nutrition.water,
    nutritionTargets: nutrition.targets,
    sports: sports.sports,
    sportSessions: sports.sessions,
    fixtures: sports.fixtures,
    checkIns: recovery.checkIns,
    injuries: recovery.injuries,
    sleepLogs: sleep.logs,
    sleepTargetMin: sleep.targetMin,
    currency: finances.currency,
    categories: [...DEFAULT_CATEGORIES, ...finances.customCategories],
    transactions: finances.transactions,
    budgets: finances.budgets,
    savingsGoals: finances.goals,
    recurring: finances.recurring,
    projects: business.projects,
    bizEntries: business.entries,
    bizMilestones: business.milestones,
    workSessions: business.sessions,
    challenges: useChallenges.getState().challenges,
    trackers: trackers.trackers,
    trackerEntries: trackers.entries,
  };
}

export type AiResult =
  | { ok: true; reply: string; truncated: boolean; proposals: StoredProposal[]; quota: AiQuota | null }
  | { ok: false; code: AiErrorCode; quota: AiQuota | null };

function quotaFrom(body: unknown, now: Date): AiQuota | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as { used?: unknown; limit?: unknown };
  if (typeof b.used !== 'number' || typeof b.limit !== 'number') return null;
  return { used: Math.max(0, b.used), limit: b.limit, day: utcDay(now) };
}

/** Sends one message. Never throws: problems come back as a code. */
export async function askAllwardAi(history: AiMessage[], text: string, now: Date = new Date()): Promise<AiResult> {
  if (!AI_AVAILABLE) return { ok: false, code: 'unavailable', quota: null };
  if (useSession.getState().status !== 'signedIn') return { ok: false, code: 'not_signed_in', quota: null };

  const body = {
    messages: historyToSend(history, text),
    context: buildAiContext(currentAiContextInputs(now)),
    localTime: localTimeLabel(now),
  };
  try {
    const { data, error } = await getSupabase().functions.invoke('ai-chat', { method: 'POST', body });
    if (!error) {
      const d = data as { reply?: unknown; truncated?: unknown; proposals?: unknown };
      if (typeof d?.reply !== 'string') return { ok: false, code: 'failed', quota: quotaFrom(data, now) };
      // The phone checks the suggestions again rather than trusting the server's shape.
      return { ok: true, reply: d.reply, truncated: d.truncated === true, proposals: storeProposals(d.proposals, uuid), quota: quotaFrom(data, now) };
    }
    // A non-2xx answer carries the server's reason in its JSON body.
    const res = (error as { context?: unknown }).context;
    if (res && typeof (res as Response).json === 'function') {
      const status = (res as Response).status;
      const payload = await (res as Response).json().catch(() => null);
      return { ok: false, code: toAiErrorCode((payload as { error?: unknown } | null)?.error, status), quota: quotaFrom(payload, now) };
    }
    return { ok: false, code: error.name === 'FunctionsFetchError' ? 'offline' : 'failed', quota: null };
  } catch {
    return { ok: false, code: 'offline', quota: null };
  }
}

/** Today's allowance from the server (null if it can't be read right now). */
export async function fetchAiQuota(now: Date = new Date()): Promise<AiQuota | null> {
  if (!AI_AVAILABLE || useSession.getState().status !== 'signedIn') return null;
  try {
    const { data, error } = await getSupabase().rpc('ai_quota');
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) return null;
    return { used: row.used, limit: row.daily_limit, day: utcDay(now) };
  } catch {
    return null;
  }
}
