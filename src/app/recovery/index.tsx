import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, ComingLater, IconButton, ListGroup, ListRow, Notice, ProgressRing, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useGym, useRecovery, useSleep, useSports } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { activeInjuries, averageRatings, checkInFor, daysSinceRest, readinessLabel, readinessScore, readinessSeries, restDaysBetween } from '@/features/recovery/logic';
import { logFor, sleepDuration } from '@/features/sleep/logic';
import { loadBetween } from '@/features/sports/logic';
import { workoutsBetween } from '@/features/gym/logic';
import { addDays, formatDayShort, startOfWeek, WEEKDAY_LETTER, weekday, type DateKey } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';
import { FEATURE_MAP } from '@/features/registry/features';
import { useSleepLogs } from '@/hooks/useSleepLogs';
import { PhoneHealthCard } from '@/features/health/HealthParts';

export default function RecoveryOverview() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const { checkIns, injuries } = useRecovery();
  const sleepLogs = useSleepLogs();
  const sleepTarget = useSleep((s) => s.targetMin);
  const sportSessions = useSports((s) => s.sessions);
  const workouts = useGym((s) => s.workouts);
  const sleepFor = (d: DateKey) => { const l = logFor(sleepLogs, d); return l ? sleepDuration(l.bedMin, l.wakeMin) : null; };
  const todayCheck = checkInFor(checkIns, today);
  const score = todayCheck ? readinessScore(todayCheck, sleepFor(today), sleepTarget) : null;
  const series = readinessSeries(checkIns, today, 7, sleepFor);
  const ws = startOfWeek(today);
  const avg = averageRatings(checkIns, addDays(today, -6), today);
  const since = daysSinceRest(checkIns, today);
  const active = activeInjuries(injuries);
  const resolved = injuries.length - active.length;
  const load = loadBetween(sportSessions, addDays(today, -6), today);
  const gymCount = workoutsBetween(workouts, addDays(today, -6), today).length;
  const color = FEATURE_MAP.recovery.color;

  return (
    <Screen header={<ScreenHeader largeTitle="Recovery" right={<IconButton icon="plus" label="Daily check-in" variant="accent" onPress={() => router.push('/recovery/check-in')} />} />}>
      <Notice icon="shield" message="ALLWARD doesn’t diagnose injuries or give medical advice. If something hurts or isn’t improving, see a doctor or physio." />
      {todayCheck && score !== null ? (
        <Card onPress={() => router.push(`/recovery/check-in?id=${todayCheck.id}`)} accessibilityLabel={`Today's readiness ${score}. Edit check-in`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <ProgressRing value={score / 100} color={color} label="Readiness">
            <AppText variant="title">{score}</AppText>
          </ProgressRing>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="label" tone="secondary">Today</AppText>
            <AppText variant="heading">{readinessLabel(score)}</AppText>
            <AppText variant="caption" tone="secondary">Soreness {todayCheck.soreness}/5 · Fatigue {todayCheck.fatigue}/5 · Energy {todayCheck.energy}/5{todayCheck.restDay ? ' · Rest day' : ''}</AppText>
          </View>
        </Card>
      ) : (
        <Button label="Check in for today" icon="heart" onPress={() => router.push('/recovery/check-in')} />
      )}

      {checkIns.length ? (
        <>
          <StatsCard items={[
            { value: since === null ? '–' : String(since), label: 'Since rest day' },
            { value: String(restDaysBetween(checkIns, ws, addDays(ws, 6))), label: 'Rest days (wk)' },
            { value: avg.soreness === null ? '–' : formatNumber(avg.soreness, 1), label: 'Soreness (7d)' },
          ]} />
          <Card style={{ gap: spacing.md }}>
            <AppText variant="label" tone="secondary">Readiness — last 7 days</AppText>
            <BarChart color={color} data={series.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: (d.score ?? 0) / 100, highlight: d.date === today }))} />
          </Card>
        </>
      ) : null}
      {load || gymCount ? (
        <AppText variant="caption" tone="secondary">Last 7 days: {gymCount ? `${gymCount} gym workout${gymCount === 1 ? '' : 's'}` : ''}{gymCount && load ? ' · ' : ''}{load ? `${load} AU sports load` : ''}.</AppText>
      ) : null}
      <PhoneHealthCard today={today} color={color} />
      <AppText variant="caption" tone="tertiary">Readiness is a simple score from your own ratings{sleepLogs.length ? ' and last night’s sleep' : ''}. It’s a guide to how you feel, not a medical measure.</AppText>

      <SectionHeader title="Injuries & rehab" actionLabel="Add" onAction={() => router.push('/recovery/injury-edit')} />
      {active.length ? (
        <ListGroup>
          {active.map((i) => <ListRow key={i.id} icon="bandage" iconColor={color} title={i.name} subtitle={`${i.area} · since ${formatDayShort(i.startDate)} · ${i.status === 'active' ? 'Active' : 'Recovering'}`} onPress={() => router.push(`/recovery/injury?id=${i.id}`)} />)}
        </ListGroup>
      ) : <AppText variant="caption" tone="secondary">No active injuries. Log one to keep rehab exercises, pain notes and your physio’s advice in one place.</AppText>}
      {resolved ? (
        <ListGroup>
          {injuries.filter((i) => i.status === 'resolved').map((i) => <ListRow key={i.id} title={i.name} subtitle={`Resolved${i.resolvedDate ? ' ' + formatDayShort(i.resolvedDate) : ''}`} onPress={() => router.push(`/recovery/injury?id=${i.id}`)} />)}
        </ListGroup>
      ) : null}

      {checkIns.length ? (
        <>
          <SectionHeader title="Recent check-ins" />
          <ListGroup>
            {[...checkIns].sort(byDateDesc((c) => c.date)).slice(0, 10).map((c) => (
              <ListRow key={c.id} title={`${readinessScore(c, sleepFor(c.date), sleepTarget)} · ${readinessLabel(readinessScore(c, sleepFor(c.date), sleepTarget))}`} subtitle={`${formatDayShort(c.date)}${c.restDay ? ' · Rest day' : ''}${c.sorePlaces?.length ? ' · ' + c.sorePlaces.join(', ') : ''}`} onPress={() => router.push(`/recovery/check-in?id=${c.id}`)} />
            ))}
          </ListGroup>
        </>
      ) : null}
      <ComingLater items={['Readiness that uses heart rate and HRV', 'Workload warnings linked to your training plan']} />
    </Screen>
  );
}
