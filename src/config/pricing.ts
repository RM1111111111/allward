/**
 * PROVISIONAL pricing — configurable, not final. No live payments exist yet.
 * Real prices will come from the App Store / Google Play via the subscription
 * provider (RevenueCat planned) in Phase 8.
 */
export const PRICING = {
  currency: 'AUD',
  monthly: 14.99,
  annual: 99.99,
  trialDays: 14,
} as const;

/**
 * While subscriptions are not integrated, every feature stays unlocked so the
 * whole app can be built and tested. Flip to true once purchases work.
 */
export const ENFORCE_ENTITLEMENTS = false;
