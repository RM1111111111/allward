import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, EmptyState, IconButton, NumberField, ProgressRing, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { monthlyNeeded, savedCents, toCents, validateAmount } from '@/features/finances/logic';
import { formatDayLong, formatDayShort } from '@/utilities/dates';
import { currencySymbol, formatMoney, formatPercent } from '@/utilities/format';

export default function SavingsGoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const goal = useFinances((s) => s.goals.find((g) => g.id === id));
  const currency = useFinances((s) => s.currency);
  const { addContribution, deleteContribution } = useFinances.getState();
  const [dir, setDir] = useState<'in' | 'out'>('in');
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!goal) return <Screen header={<ScreenHeader title="Savings goal" />}><EmptyState icon="piggy" title="Goal not found" /></Screen>;
  const saved = savedCents(goal);
  const ratio = goal.targetCents ? saved / goal.targetCents : 0;
  const perMonth = monthlyNeeded(goal, today);
  const m = (c: number) => formatMoney(c / 100, currency);

  return (
    <Screen header={<ScreenHeader title={goal.name} right={<IconButton icon="edit" label="Edit goal" onPress={() => router.push(`/finances/goal-edit?id=${goal.id}`)} />} />}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <ProgressRing value={ratio} color={goal.color} size={96} label={`${formatPercent(ratio)} saved`}>
          <AppText variant="heading">{formatPercent(Math.min(ratio, 9.99))}</AppText>
        </ProgressRing>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="title">{m(saved)}</AppText>
          <AppText tone="secondary">of {m(goal.targetCents)}</AppText>
          {saved >= goal.targetCents ? <AppText tone="accent" variant="bodyStrong">Goal reached</AppText> : null}
          {goal.deadline ? <AppText variant="caption" tone="secondary">By {formatDayLong(goal.deadline)}{perMonth ? ` · about ${m(perMonth)} a month` : ''}</AppText> : null}
        </View>
      </Card>
      <SectionHeader title="Add or take out" />
      <SegmentedControl options={[{ value: 'in', label: 'Add money' }, { value: 'out', label: 'Take out' }]} value={dir} onChange={setDir} />
      <NumberField label="Amount" value={amount} onChange={setAmount} prefix={currencySymbol(currency)} decimals={2} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={60} />
      {err ? <AppText variant="caption" tone="danger">{err}</AppText> : null}
      <Button label={dir === 'in' ? 'Add to savings' : 'Take out of savings'} size="md" onPress={() => {
        const e = validateAmount(amount);
        if (e) { setErr(e); return; }
        if (dir === 'out' && toCents(amount!) > saved) { setErr('You can’t take out more than you’ve saved.'); return; }
        addContribution(goal.id, { date: today, amountCents: (dir === 'in' ? 1 : -1) * toCents(amount!), note: note.trim() || undefined });
        setAmount(null); setNote(''); setErr(null);
      }} />
      <AppText variant="caption" tone="tertiary">This tracks money you’ve set aside. It doesn’t move money between bank accounts.</AppText>
      {goal.contributions.length ? (
        <>
          <SectionHeader title="History" />
          <Card style={{ gap: spacing.sm }}>
            {[...goal.contributions].reverse().map((c) => (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View style={{ flex: 1 }}>
                  <AppText>{c.amountCents >= 0 ? '+' : '−'}{m(Math.abs(c.amountCents))}</AppText>
                  <AppText variant="caption" tone="secondary">{formatDayShort(c.date)}{c.note ? ` · ${c.note}` : ''}</AppText>
                </View>
                <IconButton icon="trash" label="Delete entry" size={32} onPress={() => deleteContribution(goal.id, c.id)} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
