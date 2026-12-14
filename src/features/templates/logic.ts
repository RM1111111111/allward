import type { Template, TemplateKind } from './types';

/** Split a monthly total (cents) by shares; rounding leftovers go to the largest share so the parts add up exactly. */
export function splitBudget(totalCents: number, shares: { categoryId: string; share: number }[]): { categoryId: string; amountCents: number }[] {
  const totalShare = shares.reduce((n, s) => n + s.share, 0) || 1;
  const parts = shares.map((s) => ({ categoryId: s.categoryId, amountCents: Math.floor((totalCents * s.share) / totalShare) }));
  const diff = totalCents - parts.reduce((n, p) => n + p.amountCents, 0);
  if (parts.length && diff) {
    const i = shares.reduce((best, s, j) => (s.share > shares[best].share ? j : best), 0);
    parts[i].amountCents += diff;
  }
  return parts;
}

/** One-line summary of what applying the template will create. */
export function templateSummary(t: Template): string {
  switch (t.kind) {
    case 'habits': return `${t.data.habits.length} habit${t.data.habits.length === 1 ? '' : 's'}`;
    case 'gym': return `${t.data.routines.length} routine${t.data.routines.length === 1 ? '' : 's'}`;
    case 'challenge': return `${t.data.durationDays} days · ${t.data.rules.length} daily rule${t.data.rules.length === 1 ? '' : 's'}${t.data.strict ? ' · strict' : ''}`;
    case 'budgets': return `${t.data.shares.length} category budgets`;
    case 'trackers': return `${t.data.trackers.length} tracker${t.data.trackers.length === 1 ? '' : 's'}`;
  }
}

export function filterTemplates(list: Template[], kind: TemplateKind | null, q: string): Template[] {
  const s = q.trim().toLowerCase();
  return list.filter((t) => (!kind || t.kind === kind) && (!s || t.name.toLowerCase().includes(s) || t.description.toLowerCase().includes(s)));
}
