import { JournalLock } from '@/features/journal/JournalLock';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Badge, Button, Card, EmptyState, IconButton, Notice, Screen, ScreenHeader, SectionHeader, StatsCard, TextField } from '@/components';
import { useJournal } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { averageMood, journalStreak, moodSeries, promptFor, searchEntries } from '@/features/journal/logic';
import { MOOD_LABELS } from '@/features/journal/types';
import { FEATURE_MAP } from '@/features/registry/features';
import { addDays, formatDayLong, formatMonthYear, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';

const COLOR = FEATURE_MAP.journal.color;

export default function JournalLocked() {
  return <JournalLock><Journal /></JournalLock>;
}

function Journal() {
  const { colors, spacing, radius } = useTheme();
  const { today } = useNow();
  const entries = useJournal((s) => s.entries);
  const [q, setQ] = useState('');
  const todays = entries.filter((e) => e.date === today);
  const sorted = [...searchEntries(entries, q)].sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
  const groups: { month: string; items: typeof sorted }[] = [];
  for (const e of sorted) {
    const m = formatMonthYear(e.date);
    if (groups[groups.length - 1]?.month !== m) groups.push({ month: m, items: [] });
    groups[groups.length - 1].items.push(e);
  }
  const mood7 = averageMood(entries, addDays(today, -6), today);
  const series = moodSeries(entries, today, 7);

  return (
    <Screen header={<ScreenHeader largeTitle="Journal" right={<IconButton icon="plus" label="New entry" variant="accent" onPress={() => router.push('/journal/entry')} />} />}>
      <Card style={{ gap: spacing.md }}>
        <AppText variant="label" tone="secondary">Today’s prompt</AppText>
        <AppText variant="heading">{promptFor(today)}</AppText>
        {todays.length ? (
          <Button label="Continue today’s entry" variant="secondary" size="md" icon="pen" onPress={() => router.push(`/journal/entry?id=${todays[0].id}`)} />
        ) : (
          <Button label="Write today’s entry" size="md" icon="pen" onPress={() => router.push(`/journal/entry?prompt=1`)} />
        )}
      </Card>

      {entries.length === 0 ? (
        <EmptyState icon="notebook" title="Your private journal" message="Reflect on your day, note what you’re grateful for and track your mood over time." />
      ) : (
        <>
          <StatsCard items={[
            { value: String(entries.length), label: 'Entries' },
            { value: String(journalStreak(entries, today)), label: 'Day streak' },
            { value: mood7 !== null ? formatNumber(mood7, 1) : '—', label: 'Mood (7 days)' },
          ]} />
          {series.some((d) => d.mood !== null) ? (
            <Card style={{ gap: spacing.md }}>
              <AppText variant="label" tone="secondary">Mood this week</AppText>
              <BarChart data={series.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.mood ? d.mood / 5 : 0, highlight: d.mood !== null }))} color={COLOR} />
            </Card>
          ) : null}
          <TextField icon="search" value={q} onChangeText={setQ} placeholder="Search your journal" accessibilityLabel="Search journal" />
          {groups.map((g) => (
            <View key={g.month} style={{ gap: spacing.sm }}>
              <SectionHeader title={g.month} />
              {g.items.map((e) => (
                <Pressable key={e.id} onPress={() => router.push(`/journal/entry?id=${e.id}`)} accessibilityRole="button" accessibilityLabel={`${formatDayLong(e.date)}${e.title ? ', ' + e.title : ''}`}
                  style={({ pressed }) => ({ padding: spacing.md, borderRadius: radius.md, backgroundColor: pressed ? colors.surfacePressed : colors.surface, gap: 4 })}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>{formatDayLong(e.date)}</AppText>
                    {e.mood ? <Badge label={MOOD_LABELS[e.mood - 1]} color={COLOR} /> : null}
                  </View>
                  {e.title ? <AppText variant="bodyStrong" numberOfLines={1}>{e.title}</AppText> : null}
                  {e.body ? <AppText tone="secondary" numberOfLines={2}>{e.body}</AppText> : null}
                  {e.gratitude.length ? <AppText variant="caption" tone="tertiary" numberOfLines={1}>Grateful for: {e.gratitude.join(' · ')}</AppText> : null}
                </Pressable>
              ))}
            </View>
          ))}
          {q && !sorted.length ? <AppText tone="secondary" align="center">No entries match “{q}”.</AppText> : null}
        </>
      )}
      <Notice icon="lock" message="Your journal is stored only on this device and is never shared with ALLWARD AI or groups. A passcode/Face ID lock is coming with the installed app." />
    </Screen>
  );
}
