import type { DateKey } from '@/utilities/dates';

export interface Sport {
  id: string;
  createdAt: string;
  name: string;
  color: string;
  team?: string;
  position?: string;
  archived: boolean;
}

export type SportSessionKind = 'training' | 'match' | 'conditioning' | 'skills' | 'other';

export const SESSION_KINDS: { value: SportSessionKind; label: string }[] = [
  { value: 'training', label: 'Training' },
  { value: 'match', label: 'Match' },
  { value: 'skills', label: 'Skills' },
  { value: 'conditioning', label: 'Conditioning' },
  { value: 'other', label: 'Other' },
];

export type MatchResult = 'win' | 'loss' | 'draw';

export interface SportSession {
  id: string;
  createdAt: string;
  sportId: string | null;
  date: DateKey;
  kind: SportSessionKind;
  minutes: number;
  /** Session RPE, 1 (very easy) … 10 (maximal). */
  rpe: number;
  opponent?: string;
  result?: MatchResult | null;
  scoreFor?: number | null;
  scoreAgainst?: number | null;
  /** Free text, e.g. "2 goals, 1 assist". */
  stats?: string;
  notes?: string;
}

export interface Fixture {
  id: string;
  createdAt: string;
  sportId: string | null;
  date: DateKey;
  time: number | null;
  opponent: string;
  venue?: string;
  home: boolean | null;
  /** Planner event created for this fixture, if the user chose to add it. */
  plannerEventId?: string | null;
}
