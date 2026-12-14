/**
 * DOMAIN EVENT BUS — how features talk to each other.
 *
 * Records are the source of truth; derived numbers (streaks, goal progress,
 * free time) are recomputed from them. Events exist for SIDE EFFECTS that
 * other features need to react to: e.g. "workout.completed" will update a
 * linked challenge, refresh group metrics, or invalidate AI context.
 *
 * Every event has a unique id. The bus ignores an id it has already
 * delivered, so retries can never apply the same effect twice (idempotency).
 */
import { uuid } from '@/utilities/id';

export type DomainEvent =
  | { type: 'habit.completion.changed'; habitId: string; date: string; status: 'done' | 'rest' | null }
  | { type: 'habit.deleted'; habitId: string }
  | { type: 'goal.completed'; goalId: string }
  | { type: 'goal.deleted'; goalId: string }
  | { type: 'task.completed'; taskId: string; goalId: string | null }
  | { type: 'calendar.event.saved'; eventId: string; category: string }
  | { type: 'calendar.event.deleted'; eventId: string }
  | { type: 'features.changed'; enabled: string[] };

export type EventEnvelope<E extends DomainEvent = DomainEvent> = E & { id: string; at: string };
type Handler = (e: EventEnvelope) => void;

export function createEventBus(maxRemembered = 500) {
  const handlers = new Map<string, Set<Handler>>();
  const delivered: string[] = [];
  const deliveredSet = new Set<string>();

  function on<T extends DomainEvent['type'] | '*'>(type: T, handler: Handler): () => void {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type)!.add(handler);
    return () => handlers.get(type)?.delete(handler);
  }

  function emit(event: DomainEvent, id: string = uuid()): boolean {
    if (deliveredSet.has(id)) return false;
    deliveredSet.add(id);
    delivered.push(id);
    if (delivered.length > maxRemembered) deliveredSet.delete(delivered.shift()!);
    const env = { ...event, id, at: new Date().toISOString() } as EventEnvelope;
    for (const h of handlers.get(event.type) ?? []) safe(h, env);
    for (const h of handlers.get('*') ?? []) safe(h, env);
    return true;
  }

  return { on, emit };
}

function safe(h: Handler, e: EventEnvelope) {
  try {
    h(e);
  } catch (err) {
    // A failing subscriber must never break the action that emitted the event.
    console.warn('[events] handler failed for', e.type, err);
  }
}

export const bus = createEventBus();
