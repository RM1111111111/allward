import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Badge, Card, ComingLater, EmptyState, IconButton, ListGroup, ListRow, ProgressBar, Screen, ScreenHeader, SectionHeader } from '@/components';
import { useChallenges } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { challengeStatus, completedDays, dayNumber, endDate } from '@/features/challenges/logic';
import { CHALLENGE_PRESETS } from '@/features/challenges/types';
import { StatusBadge } from '@/features/challenges/parts';
import { formatDayShort } from '@/utilities/dates';

export default function ChallengesOverview() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const challenges = useChallenges((s) => s.challenges);
  const withStatus = challenges.map((c) => ({ c, status: challengeStatus(c, today) }));
  const current = withStatus.filter((x) => x.status === 'active' || x.status === 'upcoming' || x.status === 'failed');
  const past = withStatus.filter((x) => x.status === 'completed' || x.status === 'ended').sort((a, b) => (a.c.startDate < b.c.startDate ? 1 : -1));

  return (
    <Screen header={<ScreenHeader largeTitle="Challenges" right={<IconButton icon="plus" label="New challenge" variant="accent" onPress={() => router.push('/challenges/edit')} />} />}>
      {current.length ? (
        <View style={{ gap: spacing.md }}>
          {current.map(({ c, status }) => {
            const doneToday = (c.checks[today] ?? []).filter((id) => c.rules.some((r) => r.id === id)).length;
            return (
              <Card key={c.id} onPress={() => router.push(`/challenges/challenge?id=${c.id}`)} accessibilityLabel={`Open ${c.name}`} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>{c.name}</AppText>
                  <StatusBadge status={status} color={c.color} />
                </View>
                <AppText variant="caption" tone="secondary">
                  {status === 'upcoming' ? `Starts ${formatDayShort(c.startDate)} · ${c.durationDays} days` : `Day ${dayNumber(c, today)} of ${c.durationDays} · today ${doneToday}/${c.rules.length} done`}
                </AppText>
                <ProgressBar value={completedDays(c) / c.durationDays} color={c.color} label={`${c.name} progress`} />
              </Card>
            );
          })}
        </View>
      ) : (
        <EmptyState icon="flag" title="No challenge running" message="Pick a challenge below or make your own: set daily rules and a length, then tick off each day." />
      )}

      <SectionHeader title="Start a challenge" />
      <View style={{ gap: spacing.sm }}>
        {CHALLENGE_PRESETS.map((p) => (
          <Card key={p.id} onPress={() => router.push(`/challenges/edit?preset=${p.id}`)} accessibilityLabel={`Start ${p.name}`} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.color }} />
              <AppText variant="bodyStrong" style={{ flex: 1 }}>{p.name}</AppText>
              {p.strict ? <Badge label="Strict" color={p.color} /> : null}
            </View>
            <AppText variant="caption" tone="secondary">{p.description}</AppText>
            <AppText variant="caption" tone="tertiary">{p.durationDays} days · {p.rules.length} daily rules</AppText>
          </Card>
        ))}
      </View>

      {past.length ? (
        <>
          <SectionHeader title="Past challenges" />
          <ListGroup>
            {past.map(({ c, status }) => (
              <ListRow key={c.id} title={c.name} subtitle={`${formatDayShort(c.startDate)} – ${formatDayShort(endDate(c))} · ${completedDays(c)}/${c.durationDays} days`} value={status === 'completed' ? 'Completed' : 'Ended'} onPress={() => router.push(`/challenges/challenge?id=${c.id}`)} />
            ))}
          </ListGroup>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">Challenges are personal and private to this device. Presets are general suggestions — adjust rules to suit your health and circumstances.</AppText>
      <ComingLater items={['Group challenges with friends (with Groups)', 'Optional leaderboards (no health metrics shared)', 'Auto-ticking rules from linked trackers']} />
    </Screen>
  );
}
