/** Small immutable helpers shared by feature stores. */
import { uuid } from '@/utilities/id';

export interface Entity {
  id: string;
  createdAt: string;
}

export function entity<T extends object>(input: T): T & Entity {
  return { ...input, id: uuid(), createdAt: new Date().toISOString() };
}

export function patchById<T extends { id: string }>(list: T[], id: string, patch: Partial<NoInfer<T>>): T[] {
  return list.map((x) => (x.id === id ? { ...x, ...patch } : x));
}

export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter((x) => x.id !== id);
}

/** Newest first by a date key / ISO string field. */
export function byDateDesc<T>(get: (x: T) => string) {
  return (a: T, b: T) => (get(a) < get(b) ? 1 : get(a) > get(b) ? -1 : 0);
}
