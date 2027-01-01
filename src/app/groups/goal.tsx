import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, NumberField, Screen, ScreenHeader, SegmentedControl, TextField, goBack } from '@/components';
import { METRICS, METRIC_MAP, goalDates, validateGoal, type MetricId } from '@/features/groups/logic';
import { createGoal } from '@/services/groups';

export default function NewGoal() {
  const id = String(useLocalSearchParams<{ id: string }>().id ?? '');
  const [metric, setMetric] = useState<MetricId>('study_minutes');
  const [mode, setMode] = useState<'together' | 'each'>('together');
  const [amount, setAmount] = useState<number | null>(10);
  const [weeks, setWeeks] = useState<1 | 2 | 4>(1);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const minutes = METRIC_MAP[metric].unit === 'minutes';
  const target = amount === null ? 0 : minutes ? Math.round(amount * 60) : Math.round(amount);
  const suggested = `${mode === 'together' ? 'Together' : 'Each'}: ${amount ?? 0} ${minutes ? 'h of ' + METRIC_MAP[metric].label.toLowerCase() : METRIC_MAP[metric].label.toLowerCase()}`;

  const save = async () => {
    const name = title.trim() || suggested;
    const e = validateGoal(name, target);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      const { starts, ends } = goalDates(weeks);
      await createGoal(id, { title: name, metric, target, mode, starts, ends });
      goBack(`/groups/group?id=${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="New group goal" />} footer={<Button label="Add goal" onPress={save} loading={busy} />}>
      <AppText variant="label" tone="secondary">Counts</AppText>
      <ChipRow>{METRICS.map((m) => <Chip key={m.id} label={m.label} icon={m.icon} selected={metric === m.id} onPress={() => { setMetric(m.id); setAmount(m.unit === 'minutes' ? 10 : 3); }} />)}</ChipRow>
      <SegmentedControl value={mode} onChange={setMode} options={[{ value: 'together', label: 'Together' }, { value: 'each', label: 'Each person' }]} />
      <NumberField label={minutes ? 'Target (hours)' : 'Target'} value={amount} onChange={setAmount} decimals={minutes ? 1 : 0} min={0} />
      <AppText variant="label" tone="secondary">How long</AppText>
      <ChipRow>{([1, 2, 4] as const).map((w) => <Chip key={w} label={w === 1 ? 'This week' : `${w} weeks`} selected={weeks === w} onPress={() => setWeeks(w)} />)}</ChipRow>
      <TextField label="Name (optional)" value={title} onChangeText={setTitle} maxLength={60} placeholder={suggested} />
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      <AppText variant="caption" tone="tertiary">Only people who share {METRIC_MAP[metric].label.toLowerCase()} with this group count towards it. Goals count whole weeks, Monday to Sunday.</AppText>
    </Screen>
  );
}
