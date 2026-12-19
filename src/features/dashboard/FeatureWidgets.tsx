/**
 * Dashboard widgets for feature sections (Study, Gym, Sleep …). Each shows one
 * real headline number from the user's records, a caption, and — when large —
 * the last 7 days. Tapping opens the feature.
 */
import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Card, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { useBusiness, useChallenges, useTrackers, useFinances, useFocus, useGym, useJournal, useNutrition, useRecovery, useSleep, useSports, useStudy } from '@/state';
import { budgetStatus, totals } from '@/features/finances/logic';
import { profitSeries, projectTotals } from '@/features/business/logic';
import { useNow } from '@/hooks/useToday';
import { FEATURE_MAP, type FeatureId } from '@/features/registry/features';
import { minutesOn, upcomingAssessments, weekSeries, countdownLabel } from '@/features/study/logic';
import { focusMinutesOn, focusWeek } from '@/features/focus/logic';
import { journalStreak } from '@/features/journal/logic';
import { gymStreakWeeks, weekWorkoutDays, workoutsBetween } from '@/features/gym/logic';
import { logFor, nightsSeries, sleepDuration } from '@/features/sleep/logic';
import { checkInFor, readinessFor, readinessLabel, readinessSeries } from '@/features/recovery/logic';
import { loadBetween, upcomingFixtures, weekLoadSeries } from '@/features/sports/logic';
import { caloriesSeries, dayTotals } from '@/features/nutrition/logic';
import { challengeStatus, dayNumber, isDayComplete } from '@/features/challenges/logic';
import { dayValue } from '@/features/trackers/logic';
import { addDays, endOfMonth, formatDayShort, formatDuration, formatMonthShort, startOfMonth, startOfWeek, WEEKDAY_LETTER, weekday, type DateKey } from '@/utilities/dates';
import { formatMoney, formatNumber } from '@/utilities/format';
import type { WidgetSize } from './widgets';
import { useSleepLogs } from '@/hooks/useSleepLogs';

export type FeatureWidgetId = 'study' | 'focus' | 'journal' | 'gym' | 'sleep' | 'recovery' | 'sports' | 'nutrition' | 'finances' | 'business' | 'challenges' | 'trackers';

interface Data { value: string; caption: string; series?: { date: DateKey; v: number; label?: string }[] }

function Shell({ feature, size, data }: { feature: FeatureId; size: WidgetSize; data: Data }) {
  const { colors, spacing, typography } = useTheme();
  const f = FEATURE_MAP[feature];
  const { today } = useNow();
  const max = Math.max(1, ...(data.series ?? []).map((d) => d.v));
  // Web can't auto-fit text, so long values ("2 workouts") step down in size instead of being cut off.
  const valueSize = data.value.length <= 7 ? 30 : Math.max(20, Math.floor((30 * 7) / data.value.length) + 1);
  const name = feature === 'customTrackers' ? 'Trackers' : f.name;
  return (
    <Card onPress={() => router.push(f.route)} accessibilityLabel={`${f.name}: ${data.value}. ${data.caption}`} style={{ flex: 1, gap: spacing.md, minHeight: size === 'small' ? 150 : undefined }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={f.icon} size={14} color={f.color} />
        <AppText variant="label" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>{name}</AppText>
        <Icon name="chevronRight" size={14} color={colors.textTertiary} />
      </View>
      <View style={{ flexDirection: size === 'large' ? 'row' : 'column', gap: spacing.md, alignItems: size === 'large' ? 'flex-end' : 'stretch', flex: 1 }}>
        <View style={{ gap: 2, flex: size === 'large' ? 1 : undefined, justifyContent: 'flex-end' }}>
          <AppText style={{ ...typography.stat, fontSize: valueSize, lineHeight: valueSize + 4, letterSpacing: -0.8 }} numberOfLines={1} adjustsFontSizeToFit>{data.value}</AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={2}>{data.caption}</AppText>
        </View>
        {size === 'large' && data.series ? (
          <View style={{ flex: 1.2 }}>
            <BarChart height={56} color={f.color} data={data.series.map((d) => ({ label: d.label ?? WEEKDAY_LETTER[weekday(d.date)], value: Math.max(0, d.v) / max, highlight: d.label ? d.date === startOfMonth(today) : d.date === today }))} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function StudyW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const sessions = useStudy((s) => s.sessions);
  const assessments = useStudy((s) => s.assessments);
  const next = upcomingAssessments(assessments, today)[0];
  const mins = minutesOn(sessions, today);
  return <Shell feature="study" size={size} data={{ value: formatDuration(mins), caption: next ? `${next.title} · ${countdownLabel(next.due, today)}` : 'studied today', series: weekSeries(sessions, today).map((d) => ({ date: d.date, v: d.minutes })) }} />;
}

function FocusW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const sessions = useFocus((s) => s.sessions);
  const active = useFocus((s) => s.active);
  return <Shell feature="focus" size={size} data={{ value: formatDuration(focusMinutesOn(sessions, today)), caption: active ? (active.phase === 'break' ? 'On a break' : 'Session running') : 'focused today', series: focusWeek(sessions, today).map((d) => ({ date: d.date, v: d.minutes })) }} />;
}

function JournalW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const entries = useJournal((s) => s.entries);
  const streak = journalStreak(entries, today);
  const wroteToday = entries.some((e) => e.date === today);
  return <Shell feature="journal" size={size} data={{ value: `${streak} day${streak === 1 ? '' : 's'}`, caption: wroteToday ? 'Written today' : entries.length ? 'Not written today' : 'Start your first entry' }} />;
}

function GymW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const workouts = useGym((s) => s.workouts);
  const active = workouts.find((w) => w.endedAt === null);
  const ws = startOfWeek(today);
  const n = workoutsBetween(workouts, ws, addDays(ws, 6)).length;
  const streak = gymStreakWeeks(workouts, today);
  return <Shell feature="gym" size={size} data={{ value: `${n} workout${n === 1 ? '' : 's'}`, caption: active ? 'Workout in progress' : streak > 1 ? `this week · ${streak}-week streak` : 'this week', series: weekWorkoutDays(workouts, today).map((d) => ({ date: d.date, v: d.count })) }} />;
}

function SleepW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const logs = useSleepLogs();
  const target = useSleep((s) => s.targetMin);
  const l = logFor(logs, today);
  return <Shell feature="sleep" size={size} data={{ value: l ? formatDuration(sleepDuration(l.bedMin, l.wakeMin)) : '–', caption: l ? `last night · target ${formatDuration(target)}` : 'Log last night', series: nightsSeries(logs, today, 7).map((d) => ({ date: d.date, v: d.minutes ?? 0 })) }} />;
}

function RecoveryW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const checkIns = useRecovery((s) => s.checkIns);
  const logs = useSleepLogs();
  const target = useSleep((s) => s.targetMin);
  const c = checkInFor(checkIns, today);
  const score = c ? readinessFor(c, logs, target) : null;
  return <Shell feature="recovery" size={size} data={{ value: score === null ? '–' : String(score), caption: score === null ? 'Check in for today' : `readiness · ${readinessLabel(score)}`, series: readinessSeries(checkIns, today, 7, logs, target).map((d) => ({ date: d.date, v: d.score ?? 0 })) }} />;
}

function SportsW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const sessions = useSports((s) => s.sessions);
  const fixtures = useSports((s) => s.fixtures);
  const next = upcomingFixtures(fixtures, today)[0];
  const ws = startOfWeek(today);
  return <Shell feature="sports" size={size} data={{ value: `${loadBetween(sessions, ws, addDays(ws, 6))} AU`, caption: next ? `Next: vs ${next.opponent}, ${next.date === today ? 'today' : formatDayShort(next.date)}` : 'training load this week', series: weekLoadSeries(sessions, today).map((d) => ({ date: d.date, v: d.load })) }} />;
}

function NutritionW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const logs = useNutrition((s) => s.logs);
  const target = useNutrition((s) => s.targets.calories);
  const t = dayTotals(logs, today);
  return <Shell feature="nutrition" size={size} data={{ value: `${formatNumber(t.calories, 0)} kcal`, caption: target ? `of ${target} · protein ${formatNumber(t.protein, 0)} g` : `today · protein ${formatNumber(t.protein, 0)} g`, series: caloriesSeries(logs, today, 7).map((d) => ({ date: d.date, v: d.calories })) }} />;
}

function FinancesW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const txs = useFinances((s) => s.transactions);
  const budgets = useFinances((s) => s.budgets);
  const currency = useFinances((s) => s.currency);
  const t = totals(txs, startOfMonth(today), endOfMonth(today));
  const overall = budgetStatus(budgets.filter((b) => b.categoryId === null), txs, today)[0];
  const caption = overall ? (overall.leftCents >= 0 ? `spent · ${formatMoney(overall.leftCents / 100, currency, true)} left in budget` : `spent · ${formatMoney(-overall.leftCents / 100, currency, true)} over budget`) : 'spent this month';
  return <Shell feature="finances" size={size} data={{ value: formatMoney(t.expense / 100, currency, true), caption }} />;
}

function BusinessW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const entries = useBusiness((s) => s.entries);
  const active = useBusiness((s) => s.active);
  const currency = useFinances((s) => s.currency);
  const t = projectTotals(entries, undefined, startOfMonth(today), endOfMonth(today));
  return <Shell feature="business" size={size} data={{ value: formatMoney(t.profit / 100, currency, true), caption: active ? 'profit this month · timer running' : 'profit this month', series: profitSeries(entries, today, undefined, 6).map((m) => ({ date: m.month, v: m.profit, label: formatMonthShort(m.month) })) }} />;
}

function ChallengesW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const challenges = useChallenges((s) => s.challenges);
  const running = challenges.filter((c) => challengeStatus(c, today) === 'active');
  const c = running[0];
  const rulesDone = c ? (c.checks[today] ?? []).filter((id) => c.rules.some((r) => r.id === id)).length : 0;
  const series = c ? Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ date: d, v: d >= c.startDate && isDayComplete(c, d) ? 1 : 0 })) : undefined;
  const data = c
    ? { value: `${rulesDone}/${c.rules.length}`, caption: `${c.name} · day ${dayNumber(c, today)} of ${c.durationDays}${running.length > 1 ? ` · +${running.length - 1} more` : ''}`, series }
    : { value: '–', caption: challenges.length ? 'No challenge running' : 'Start a challenge' };
  return <Shell feature="challenges" size={size} data={data} />;
}

function TrackersW({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const allTrackers = useTrackers((s) => s.trackers);
  const trackers = allTrackers.filter((t) => !t.archived);
  const entries = useTrackers((s) => s.entries);
  const logged = trackers.filter((t) => dayValue(t, entries, today) !== null).length;
  const series = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ date: d, v: trackers.filter((t) => dayValue(t, entries, d) !== null).length }));
  return <Shell feature="customTrackers" size={size} data={trackers.length ? { value: `${logged}/${trackers.length}`, caption: 'trackers logged today', series } : { value: '–', caption: 'Create a tracker' }} />;
}

export function FeatureWidget({ id, size }: { id: FeatureWidgetId; size: WidgetSize }) {
  switch (id) {
    case 'study': return <StudyW size={size} />;
    case 'focus': return <FocusW size={size} />;
    case 'journal': return <JournalW size={size} />;
    case 'gym': return <GymW size={size} />;
    case 'sleep': return <SleepW size={size} />;
    case 'recovery': return <RecoveryW size={size} />;
    case 'sports': return <SportsW size={size} />;
    case 'nutrition': return <NutritionW size={size} />;
    case 'finances': return <FinancesW size={size} />;
    case 'business': return <BusinessW size={size} />;
    case 'challenges': return <ChallengesW size={size} />;
    case 'trackers': return <TrackersW size={size} />;
  }
}
