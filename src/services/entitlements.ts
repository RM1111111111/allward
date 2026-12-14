/**
 * Entitlement system. Screens ask `canAccess(featureId)` — they never decide
 * subscription logic themselves. Backed by local state now; by RevenueCat +
 * server-verified receipts once subscriptions are connected.
 */
import { getFeature, type FeatureId } from '@/features/registry/features';
import { ENFORCE_ENTITLEMENTS } from '@/config/pricing';

export type Plan = 'free' | 'trial' | 'premium';

export interface Entitlement {
  plan: Plan;
  /** ISO timestamp the trial or paid period ends. */
  expiresAt: string | null;
  trialUsed: boolean;
}

export const FREE_ENTITLEMENT: Entitlement = { plan: 'free', expiresAt: null, trialUsed: false };

export function isPremiumActive(e: Entitlement, now: Date = new Date()): boolean {
  if (e.plan === 'free') return false;
  if (!e.expiresAt) return e.plan === 'premium';
  return new Date(e.expiresAt).getTime() > now.getTime();
}

export function effectivePlan(e: Entitlement, now: Date = new Date()): Plan {
  return isPremiumActive(e, now) ? e.plan : 'free';
}

export function canStartTrial(e: Entitlement): boolean {
  return !e.trialUsed && e.plan === 'free';
}

export interface AccessResult {
  allowed: boolean;
  reason: 'ok' | 'premium_required' | 'unknown_feature';
}

export function canAccess(featureId: FeatureId, e: Entitlement, opts: { enforce?: boolean; now?: Date } = {}): AccessResult {
  const def = getFeature(featureId);
  if (!def) return { allowed: false, reason: 'unknown_feature' };
  const enforce = opts.enforce ?? ENFORCE_ENTITLEMENTS;
  if (!enforce || def.tier === 'free') return { allowed: true, reason: 'ok' };
  return isPremiumActive(e, opts.now) ? { allowed: true, reason: 'ok' } : { allowed: false, reason: 'premium_required' };
}

/** Fair-use limits (provisional) — enforced server-side once AI is live. */
export const LIMITS = {
  free: { goals: 3, aiRequestsPerDay: 0 },
  premium: { goals: Infinity, aiRequestsPerDay: 100 },
} as const;
