import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, ComingLater, EmptyState, Icon, ListGroup, Screen, ScreenHeader, SectionHeader, SegmentedControl } from '@/components';
import {
  useBusiness, useChallenges, useFinances, useFocus, useGym, useHabits, useJournal, useNutrition, usePreferences, useRecovery, useSleep, useSports, useStudy, useTrackers,
} from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { buildMetrics, buildReport, change, formatMetric, periodRanges, verdict, type AnalyticsData, type MetricRow, type Period } from '@/features/analytics/logic';
import { FEATURE_MAP } from '@/features/registry/features';
import { formatDayShort } from '@/utilities/dates';
import { useSleepLogs } from '@/hooks/useSleepLogs';

function useAnalyticsData(): AnalyticsData {
  return {
    enabled: usePreferences((s) => s.enabledFeatures),
    currency: useFinances((s) => s.currency),
    habits: useHabits((s) => s.habits),
    completions: useHabits((s) => s.completions),
    study: useStudy((s) => s.sessions),
    focus: useFocus((s) => s.sessions),
    journal: useJournal((s) => s.entries),
    workouts: useGym((s) => s.workouts),
    sleep: useSleepLogs(),
    sleepTargetMin: useSleep((s) => s.targetMin),
    checkIns: useRecovery((s) => s.checkIns),
    sports: useSports((s) => s.sessions),
    food: useNutrition((s) => s.logs),
    transactions: useFinances((s) => s.transactions),
    bizEntries: useBusiness((s) => s.entries),
    bizSessions: useBusiness((s) => s.sessions),
    trackers: useTrackers((s) => s.trackers),
    trackerEntries: useTrackers((s) => s.entries),
    challenges: useChallenges((s) => s.challenges),
  };
}

function MetricLine({ row, currency }: { row: MetricRow; currency: string }) {
  const { colors, spacing } = useTheme();
  const ch = change(row);
  const v = verdict(row);
  const tone = v === 1 ? colors.accent : v === -1 ? colors.danger : colors.textSecondary;
  const f = FEATURE_MAP[row.feature];
  return (
    <View accessible accessibilityLabel={`${row.label}: ${formatMetric(row.current, row.format, currency, row.unit)}, previously ${formatMetric(row.previous, row.format, currency, row.unit)}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Icon name={f.icon} size={18} color={f.color} />
      <View style={{ flex: 1 }}>
        <AppText>{row.label}</AppText>
        <AppText variant="caption" tone="tertiary">Before: {formatMetric(row.previous, row.format, currency, row.unit)}</AppText>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <AppText variant="bodyStrong">{formatMetric(row.current, row.format, currency, row.unit)}</AppText>
        {ch !== null ? <AppText variant="caption" color={tone}>{ch > 0 ? '▲' : ch < 0 ? '▼' : ''} {Math.round(Math.abs(ch) * 100)}%</AppText> : row.previous === null || row.previous === 0 ? <AppText variant="caption" tone="tertiary">new</AppText> : null}
      </View>
    </View>
  );
}

export default function AnalyticsScreen() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const [period, setPeriod] = useState<Period>('week');
  const data = useAnalyticsData();
  const rows = buildMetrics(data, period, today);
  const ranges = periodRanges(period, today);
  const label = period === 'week' ? 'this week' : 'this month';
  const report = buildReport(rows, data.currency, label);

  return (
    <Screen header={<ScreenHeader largeTitle="Analytics" />}>
      <SegmentedControl value={period} onChange={setPeriod} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      <AppText variant="caption" tone="secondary">
        {formatDayShort(ranges.current.from)} – {formatDayShort(ranges.current.to)}, compared with {formatDayShort(ranges.previous.from)} – {formatDayShort(ranges.previous.to)} (the same number of days).
      </AppText>
      {rows.length ? (
        <>
          <Card style={{ gap: spacing.sm }}>
            <AppText variant="label" tone="secondary">{period === 'week' ? 'Weekly' : 'Monthly'} life report</AppText>
            <AppText variant="heading">{report.headline}</AppText>
            {report.lines.map((l, i) => <AppText key={i} tone="secondary">• {l}</AppText>)}
            <AppText variant="caption" tone="tertiary">Worked out automatically from your own records on this device — not AI.</AppText>
          </Card>
          <SectionHeader title="Your numbers" />
          <ListGroup>{rows.map((r) => <MetricLine key={r.key} row={r} currency={data.currency} />)}</ListGroup>
        </>
      ) : (
        <EmptyState icon="chart" title="Nothing to analyse yet" message="Analytics fills in from the features you use — habits, study, gym, sleep, money and more. Log a few things and come back." actionLabel="Go to Track" onAction={() => router.push('/track')} />
      )}
      <AppText variant="caption" tone="tertiary">Only features you have turned on are included. Hidden features keep their data.</AppText>
      <ComingLater items={['AI insights and suggestions (with ALLWARD AI)', 'Yearly review', 'Export a report as PDF']} />
    </Screen>
  );
}
