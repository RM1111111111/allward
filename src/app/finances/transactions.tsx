import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Card, EmptyState, IconButton, MonthNav, Screen, ScreenHeader, SegmentedControl, TextField } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { searchTransactions, totals } from '@/features/finances/logic';
import { categoryById, TxRow } from '@/features/finances/parts';
import { endOfMonth, isValidDateKey, startOfMonth } from '@/utilities/dates';
import { formatMoney } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';

export default function AllTransactions() {
  const { month: m } = useLocalSearchParams<{ month?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const [month, setMonth] = useState(m && isValidDateKey(m) ? startOfMonth(m) : startOfMonth(today));
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'expense' | 'income'>('all');
  const { transactions, customCategories, currency } = useFinances();
  const inMonth = transactions.filter((t) => t.date >= month && t.date <= endOfMonth(month) && (kind === 'all' || t.kind === kind));
  const list = searchTransactions(inMonth, q, (id) => categoryById(customCategories, id)?.name ?? 'Uncategorised').sort(byDateDesc((t) => t.date + t.createdAt));
  const t = totals(list, month, endOfMonth(month));
  return (
    <Screen header={<ScreenHeader title="Transactions" right={<IconButton icon="plus" label="Add transaction" variant="accent" onPress={() => router.push('/finances/transaction')} />} />}>
      <MonthNav month={month} onChange={setMonth} />
      <TextField icon="search" value={q} onChangeText={setQ} placeholder="Search notes, categories or amounts" accessibilityLabel="Search transactions" />
      <SegmentedControl options={[{ value: 'all', label: 'All' }, { value: 'expense', label: 'Spending' }, { value: 'income', label: 'Income' }]} value={kind} onChange={setKind} />
      {list.length ? (
        <>
          <AppText variant="caption" tone="secondary">{list.length} transaction{list.length === 1 ? '' : 's'} · in {formatMoney(t.income / 100, currency)} · out {formatMoney(t.expense / 100, currency)}</AppText>
          <Card style={{ paddingVertical: spacing.xs }}>{list.map((x) => <TxRow key={x.id} t={x} category={categoryById(customCategories, x.categoryId)} currency={currency} />)}</Card>
        </>
      ) : <EmptyState icon="receipt" title={q ? 'No matches' : 'Nothing this month'} message={q ? 'Try a different search.' : 'Transactions you add for this month appear here.'} />}
    </Screen>
  );
}
