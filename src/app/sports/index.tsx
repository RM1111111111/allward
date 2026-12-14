import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Badge, BarChart, Button, Card, ComingLater, EmptyState, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useSports } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { acwr, acwrLabel, loadBetween, record, sessionLoad, upcomingFixtures, weekLoadSeries } from '@/features/sports/logic';
import { SESSION_KINDS } from '@/features/sports/types';
import { Dot } from '@/features/study/parts';
import { addDays, formatDayShort, formatDuration, formatTime, startOfWeek, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { byDateDesc } from '@/state/helpers';
import { FEATURE_MAP } from '@/features/registry/features';

export default function SportsOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const { sports, sessions, fixtures } = useSports();
  const ws = startOfWeek(today);
  const weekSessions = sessions.filter((s) => s.date >= ws && s.date <= addDays(ws, 6));
  const series = weekLoadSeries(sessions, today);
  const max = Math.max(1, ...series.map((d) => d.load));
  const ratio = acwr(sessions, today);
  const upcoming = upcomingFixtures(fixtures, today).slice(0, 5);
  const pastFixtures = fixtures.filter((f) => f.date < today && !sessions.some((s) => s.kind === 'match' && s.date === f.date && s.opponent === f.opponent)).slice(-3);
  const recent = [...sessions].sort(byDateDesc((s) => s.date + s.createdAt)).slice(0, 8);
  const sportOf = (id: string | null) => sports.find((s) => s.id === id);
  const color = FEATURE_MAP.sports.color;

  return (
    <Screen header={<ScreenHeader largeTitle="Sports" right={<IconButton icon="plus" label="Log a session" variant="accent" onPress={() => router.push('/sports/session')} />} />}>
      {!sports.length && !sessions.length ? (
        <EmptyState icon="trophy" title="Add the sports you play" message="Log training and matches, see your weekly training load and keep track of results and fixtures." actionLabel="Add a sport" onAction={() => router.push('/sports/sport-edit')} />
      ) : (
        <>
          <Button label="Log training or a match" icon="plus" onPress={() => router.push('/sports/session')} />
          <StatsCard items={[
            { value: String(weekSessions.length), label: 'Sessions this week' },
            { value: String(loadBetween(sessions, ws, addDays(ws, 6))), label: 'Load (AU)' },
            { value: ratio === null ? '–' : ratio.toFixed(2), label: 'Load ratio' },
          ]} />
          <Card style={{ gap: spacing.md }}>
            <AppText variant="label" tone="secondary">Training load this week</AppText>
            <BarChart color={color} data={series.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.load / max, highlight: d.date === today }))} />
            <AppText variant="caption" tone="secondary">
              {ratio === null ? 'Load = minutes × how hard it felt (1–10). The load ratio (this week vs your 4-week average) appears after 3 weeks of logging.' : `Load ratio ${ratio.toFixed(2)} — ${acwrLabel(ratio)}. Sudden big jumps in load are worth keeping an eye on.`}
            </AppText>
          </Card>
        </>
      )}

      <SectionHeader title="Fixtures" actionLabel="Add" onAction={() => router.push('/sports/fixture')} />
      {upcoming.length ? (
        <ListGroup>
          {upcoming.map((f) => (
            <ListRow key={f.id} title={`vs ${f.opponent}`} subtitle={`${formatDayShort(f.date)}${f.time !== null ? ' · ' + formatTime(f.time) : ''}${f.venue ? ' · ' + f.venue : ''}${sportOf(f.sportId) ? ' · ' + sportOf(f.sportId)!.name : ''}`}
              right={f.home === null ? undefined : <Badge label={f.home ? 'Home' : 'Away'} />} onPress={() => router.push(`/sports/fixture?id=${f.id}`)} />
          ))}
        </ListGroup>
      ) : <AppText variant="caption" tone="secondary">No upcoming fixtures. Add games so they show here and, if you like, in your planner.</AppText>}
      {pastFixtures.map((f) => (
        <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">How did it go vs {f.opponent}?</AppText>
            <AppText variant="caption" tone="secondary">{formatDayShort(f.date)}</AppText>
          </View>
          <Button label="Log result" size="sm" variant="secondary" full={false} onPress={() => router.push(`/sports/session?fixture=${f.id}`)} />
        </Card>
      ))}

      <SectionHeader title="Your sports" actionLabel="Add" onAction={() => router.push('/sports/sport-edit')} />
      {sports.length ? (
        <ListGroup>
          {sports.filter((s) => !s.archived).map((s) => {
            const r = record(sessions, s.id);
            return <ListRow key={s.id} title={s.name} subtitle={[s.team, s.position, r.played ? `W${r.win} L${r.loss} D${r.draw}` : null].filter(Boolean).join(' · ') || 'No matches logged'} right={<Dot color={s.color} />} onPress={() => router.push(`/sports/sport-edit?id=${s.id}`)} />;
          })}
        </ListGroup>
      ) : null}

      {recent.length ? (
        <>
          <SectionHeader title="Recent sessions" />
          <ListGroup>
            {recent.map((s) => {
              const sp = sportOf(s.sportId);
              const kind = SESSION_KINDS.find((k) => k.value === s.kind)?.label;
              const res = s.kind === 'match' && s.result ? ` · ${s.result === 'win' ? 'Won' : s.result === 'loss' ? 'Lost' : 'Drew'}${s.scoreFor != null && s.scoreAgainst != null ? ` ${s.scoreFor}–${s.scoreAgainst}` : ''}` : '';
              return <ListRow key={s.id} title={`${sp?.name ?? 'Sport'} · ${kind}${s.opponent ? ` vs ${s.opponent}` : ''}`} subtitle={`${formatDayShort(s.date)} · ${formatDuration(s.minutes)} · RPE ${s.rpe}${res}`} value={`${sessionLoad(s)} AU`} onPress={() => router.push(`/sports/session?id=${s.id}`)} />;
            })}
          </ListGroup>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary" style={{ color: colors.textTertiary }}>AU = arbitrary units (minutes × effort). Useful for comparing your own weeks, not for comparing people.</AppText>
      <ComingLater items={['Teams & shared schedules (Groups)', 'Season planning', 'Sport-specific statistics', 'Wearable data']} />
    </Screen>
  );
}
