import React from 'react';
import { router } from 'expo-router';
import { AppText, Badge, EmptyState, IconButton, ListGroup, ListRow, Screen, ScreenHeader, StatsCard } from '@/components';
import { useFinances } from '@/state';
import { monthlyEquivalent } from '@/features/finances/logic';
import { FREQUENCIES } from '@/features/finances/types';
import { formatDayShort } from '@/utilities/dates';
import { formatMoney, sum } from '@/utilities/format';

export default function RecurringList() {
  const { recurring, currency } = useFinances();
  const active = recurring.filter((r) => r.active);
  const out = sum(active.filter((r) => r.kind === 'expense').map(monthlyEquivalent));
  const inc = sum(active.filter((r) => r.kind === 'income').map(monthlyEquivalent));
  const subs = sum(active.filter((r) => r.kind === 'expense' && r.subscription).map(monthlyEquivalent));
  const m = (c: number) => formatMoney(c / 100, currency, true);
  const sorted = [...recurring].sort((a, b) => Number(b.active) - Number(a.active) || (a.nextDate < b.nextDate ? -1 : 1));
  return (
    <Screen header={<ScreenHeader title="Recurring" right={<IconButton icon="plus" label="Add recurring payment" variant="accent" onPress={() => router.push('/finances/recurring-edit')} />} />}>
      {recurring.length ? (
        <>
          <StatsCard items={[{ value: m(out), label: 'Out / month' }, { value: m(subs), label: 'Subscriptions' }, { value: m(inc), label: 'In / month' }]} />
          <ListGroup>
            {sorted.map((r) => (
              <ListRow key={r.id} title={r.name} onPress={() => router.push(`/finances/recurring-edit?id=${r.id}`)}
                subtitle={`${FREQUENCIES.find((f) => f.value === r.frequency)?.label} · ${r.active ? `next ${formatDayShort(r.nextDate)}` : 'Paused'}${r.subscription ? ' · Subscription' : ''}`}
                value={`${r.kind === 'income' ? '+' : ''}${formatMoney(r.amountCents / 100, currency)}`}
                right={!r.active ? <Badge label="Paused" /> : undefined} />
            ))}
          </ListGroup>
          <AppText variant="caption" tone="tertiary">When a payment is due, ALLWARD asks you to log it on the Finances screen — nothing is recorded automatically.</AppText>
        </>
      ) : (
        <EmptyState icon="repeat" title="No recurring payments" message="Add rent, phone, gym memberships, streaming and regular pay to see what’s coming and what subscriptions really cost." actionLabel="Add one" onAction={() => router.push('/finances/recurring-edit')} />
      )}
    </Screen>
  );
}
