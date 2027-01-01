import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Card, ErrorState, Icon, LoadingState, Notice, Screen, ScreenHeader, SectionHeader, Toggle } from '@/components';
import { METRICS, formatMetric, weeklyValue, type MetricId } from '@/features/groups/logic';
import { useLoad } from '@/features/groups/useLoad';
import { getGroup, myShares, publishMyTotals, setShare } from '@/services/groups';
import { useFocus, useGym, useHabits, useSports, useStudy } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { startOfWeek, todayKey } from '@/utilities/dates';

const NEVER = 'Finances, journal, nutrition, sleep, recovery, body measurements, progress photos, health data, documents and notes can never be shared with a group.';

export default function Sharing() {
  const { colors, spacing } = useTheme();
  const id = String(useLocalSearchParams<{ id: string }>().id ?? '');
  const data = useLoad(async () => ({ group: await getGroup(id), shares: (await myShares()).filter((s) => s.group_id === id).map((s) => s.metric) }), id);
  const [busy, setBusy] = useState<MetricId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputs = {
    studySessions: useStudy((s) => s.sessions),
    focusSessions: useFocus((s) => s.sessions),
    workouts: useGym((s) => s.workouts),
    sportSessions: useSports((s) => s.sessions),
    completions: useHabits((s) => s.completions),
  };
  const week = startOfWeek(todayKey());

  const toggle = async (metric: MetricId, on: boolean) => {
    setBusy(metric); setError(null);
    const prev = data.data;
    if (prev) data.setData({ ...prev, shares: on ? [...prev.shares, metric] : prev.shares.filter((m) => m !== metric) });
    try {
      await setShare(id, metric, on);
      if (on) await publishMyTotals();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
      data.reload();
    } finally {
      setBusy(null);
    }
  };

  const header = <ScreenHeader title="What you share" />;
  if (data.loading && !data.data) return <Screen header={header}><LoadingState /></Screen>;
  if (data.error && !data.data) return <Screen header={header}><ErrorState message={data.error} onRetry={data.reload} /></Screen>;
  const shares = data.data?.shares ?? [];

  return (
    <Screen header={header}>
      <AppText tone="secondary">
        Choose what {data.data?.group?.name ?? 'this group'} can see. Only weekly totals are shared, worked out on this phone. Everything is off until you turn it on, and turning it off removes it from the group.
      </AppText>
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      <View style={{ gap: spacing.sm }}>
        {METRICS.map((m) => (
          <Card key={m.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon name={m.icon} size={20} color={colors.accentText} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{m.label}</AppText>
                <AppText variant="caption" tone="secondary">{m.shares}</AppText>
              </View>
              <Toggle label={`Share ${m.label.toLowerCase()} with this group`} value={shares.includes(m.id)} onChange={(v) => { if (busy === null) void toggle(m.id, v); }} />
            </View>
            <AppText variant="caption" tone="tertiary">This week so far: {formatMetric(m.id, weeklyValue(m.id, inputs, week))}</AppText>
          </Card>
        ))}
      </View>
      <SectionHeader title="Never shared" />
      <Notice icon="lock" message={NEVER} />
      <AppText variant="caption" tone="tertiary">Your name in groups is the one on your account. Other members see your shared totals; the group’s admins see nothing more than anyone else.</AppText>
    </Screen>
  );
}
