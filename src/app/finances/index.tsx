import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, ComingLater, EmptyState, IconButton, ListGroup, ListRow, MonthNav, ProgressRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { budgetStatus, byCategory, dueDates, monthlyEquivalent, monthSeries, savedCents, totals, upcomingRecurring } from '@/features/finances/logic';
import { categoryById, TxRow } from '@/features/finances/parts';
import { endOfMonth, formatDayShort, formatMonthShort, startOfMonth } from '@/utilities/dates';
import { formatMoney, formatPercent, sum } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';
import { FEATURE_MAP } from '@/features/registry/features';

export default function FinancesOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const [month, setMonth] = useState(startOfMonth(today));
  const { currency, customCategories, transactions, budgets, goals, recurring } = useFinances();
  const logDue = useFinances((s) => s.logDue);
  const from = month;
  const to = endOfMonth(month);
  const t = totals(transactions, from, to);
  const money = (cents: number, compact = true) => formatMoney(cents / 100, currency, compact);
  const cats = byCategory(transactions, 'expense', from, to).slice(0, 6);
  const budgetRows = budgetStatus(budgets, transactions, month);
  const series = monthSeries(transactions, month, 6);
  const maxM = Math.max(1, ...series.map((m) => Math.max(m.expense, m.income)));
  const due = recurring.map((r) => ({ r, dates: dueDates(r, today) })).filter((x) => x.dates.length);
  const soon = upcomingRecurring(recurring, today, 14);
  const subsMonthly = sum(recurring.filter((r) => r.active && r.subscription && r.kind === 'expense').map(monthlyEquivalent));
  const recent = transactions.filter((x) => x.date >= from && x.date <= to).sort(byDateDesc((x) => x.date + x.createdAt)).slice(0, 8);
  const activeGoals = goals.filter((g) => !g.archived);
  const empty = !transactions.length && !budgets.length && !goals.length && !recurring.length;
  const catName = (id: string | null) => categoryById(customCategories, id)?.name ?? 'Uncategorised';

  return (
    <Screen header={<ScreenHeader largeTitle="Finances" right={<View style={{ flexDirection: 'row' }}><IconButton icon="settings" label="Finance settings" onPress={() => router.push('/finances/settings')} /><IconButton icon="plus" label="Add transaction" variant="accent" onPress={() => router.push('/finances/transaction')} /></View>} />}>
      {empty ? (
        <EmptyState icon="wallet" title="Track your money" message="Add income and spending, set monthly budgets, save toward goals and keep an eye on subscriptions. Everything stays private on this device." actionLabel="Add your first transaction" onAction={() => router.push('/finances/transaction')} />
      ) : (
        <>
          <MonthNav month={month} onChange={setMonth} />
          <StatsCard items={[{ value: money(t.income), label: 'In' }, { value: money(t.expense), label: 'Out' }, { value: money(t.net), label: 'Left over' }]} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}><Button label="Expense" icon="minus" size="md" variant="secondary" onPress={() => router.push('/finances/transaction?kind=expense')} /></View>
            <View style={{ flex: 1 }}><Button label="Income" icon="plus" size="md" variant="secondary" onPress={() => router.push('/finances/transaction?kind=income')} /></View>
          </View>
        </>
      )}

      {due.map(({ r, dates }) => (
        <Card key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.accent }}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{r.name} is due</AppText>
            <AppText variant="caption" tone="secondary">{dates.length === 1 ? formatDayShort(dates[0]) : `${dates.length} payments since ${formatDayShort(dates[0])}`} · {money(r.amountCents, false)} each</AppText>
          </View>
          <Button label={dates.length === 1 ? 'Log it' : `Log ${dates.length}`} size="sm" full={false} onPress={() => logDue(r.id, today)} />
        </Card>
      ))}

      {budgetRows.length ? (
        <>
          <SectionHeader title="Budgets" actionLabel="Add" onAction={() => router.push('/finances/budget')} />
          <Card style={{ gap: spacing.lg }}>
            {budgetRows.map((b) => (
              <View key={b.budget.id}>
                <ProgressRow label={b.budget.categoryId ? catName(b.budget.categoryId) : 'All spending'} ratio={b.ratio} color={categoryById(customCategories, b.budget.categoryId)?.color ?? FEATURE_MAP.finances.color} overColor={colors.danger}
                  detail={b.leftCents >= 0 ? `${money(b.leftCents)} left of ${money(b.budget.amountCents)}` : `${money(-b.leftCents)} over ${money(b.budget.amountCents)}`} />
                <AppText variant="caption" tone="accent" onPress={() => router.push(`/finances/budget?id=${b.budget.id}`)} accessibilityRole="button" accessibilityLabel={`Edit ${b.budget.categoryId ? catName(b.budget.categoryId) : 'All spending'} budget`} style={{ marginTop: 4 }}>Edit</AppText>
              </View>
            ))}
          </Card>
        </>
      ) : !empty ? (
        <Button label="Set a monthly budget" icon="target" variant="ghost" size="sm" onPress={() => router.push('/finances/budget')} />
      ) : null}

      {cats.length ? (
        <>
          <SectionHeader title="Where it went" />
          <Card style={{ gap: spacing.md }}>
            {cats.map((c) => (
              <ProgressRow key={c.categoryId ?? 'none'} label={catName(c.categoryId)} detail={`${money(c.cents)} · ${formatPercent(c.cents / Math.max(1, t.expense))}`} ratio={c.cents / Math.max(1, cats[0].cents)} color={categoryById(customCategories, c.categoryId)?.color ?? colors.textTertiary} />
            ))}
          </Card>
        </>
      ) : null}

      {transactions.length ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="label" tone="secondary">Spending — last 6 months</AppText>
          <BarChart color={FEATURE_MAP.finances.color} data={series.map((m) => ({ label: formatMonthShort(m.month), value: m.expense / maxM, highlight: m.month === month }))} />
        </Card>
      ) : null}

      <SectionHeader title="Savings goals" actionLabel="New" onAction={() => router.push('/finances/goal-edit')} />
      {activeGoals.length ? (
        <Card style={{ gap: spacing.lg }}>
          {activeGoals.map((g) => {
            const saved = savedCents(g);
            return (
              <View key={g.id}>
                <ProgressRow label={g.name} ratio={g.targetCents ? saved / g.targetCents : 0} color={g.color} overColor={g.color} detail={`${money(saved)} of ${money(g.targetCents)}`} />
                <AppText variant="caption" tone="accent" onPress={() => router.push(`/finances/goal?id=${g.id}`)} accessibilityRole="button" accessibilityLabel={`Open ${g.name}`} style={{ marginTop: 4 }}>Add money or view</AppText>
              </View>
            );
          })}
        </Card>
      ) : <AppText variant="caption" tone="secondary">Saving for something? Add a goal and log what you put aside.</AppText>}

      <SectionHeader title="Recurring & subscriptions" actionLabel="Manage" onAction={() => router.push('/finances/recurring')} />
      {recurring.length ? (
        <ListGroup>
          {subsMonthly ? <ListRow icon="repeat" title="Subscriptions" subtitle="Monthly equivalent of all active subscriptions" value={money(subsMonthly)} /> : null}
          {soon.slice(0, 4).map((r) => <ListRow key={r.id} title={r.name} subtitle={`Next ${formatDayShort(r.nextDate)}`} value={money(r.amountCents, false)} onPress={() => router.push(`/finances/recurring-edit?id=${r.id}`)} />)}
          {!soon.length && !subsMonthly ? <ListRow title="Nothing due in the next 2 weeks" /> : null}
        </ListGroup>
      ) : <AppText variant="caption" tone="secondary">Add rent, phone plans, streaming and other regular payments to see what’s coming up.</AppText>}

      {recent.length ? (
        <>
          <SectionHeader title="Transactions" actionLabel="See all" onAction={() => router.push(`/finances/transactions?month=${month}`)} />
          <Card style={{ paddingVertical: spacing.xs }}>{recent.map((x) => <TxRow key={x.id} t={x} category={categoryById(customCategories, x.categoryId)} currency={currency} />)}</Card>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">Financial data is private by default and never shared with groups. ALLWARD isn’t financial advice.</AppText>
      <ComingLater items={['Bank connections (Open Banking / CDR)', 'Receipt scanning', 'Export to spreadsheet', 'AI spending insights (with your permission)']} />
    </Screen>
  );
}
