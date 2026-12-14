import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, EmptyState, Heatmap, IconButton, ListGroup, Notice, ProgressRing, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useChallenges, useTemplates } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { challengeStatus, challengeStreak, completedDays, dayNumber, endDate, firstMissedDay, isDayComplete } from '@/features/challenges/logic';
import { RuleCheck, StatusBadge } from '@/features/challenges/parts';
import { addDays, formatDayLong, formatDayShort, rangeKeys, startOfWeek } from '@/utilities/dates';

export default function ChallengeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const c = useChallenges((s) => s.challenges.find((x) => x.id === id));
  const { toggleRule, restart, endChallenge } = useChallenges.getState();
  const saveTemplate = useTemplates((s) => s.saveTemplate);
  const [day, setDay] = useState(today);
  const [confirm, setConfirm] = useState<'restart' | 'end' | null>(null);
  const [saved, setSaved] = useState(false);
  if (!c) {
    return <Screen header={<ScreenHeader title="Challenge" />}><EmptyState icon="flag" title="Challenge not found" message="It may have been deleted." actionLabel="Back to challenges" onAction={() => router.replace('/challenges')} /></Screen>;
  }
  const status = challengeStatus(c, today);
  const last = endDate(c) < today ? endDate(c) : today;
  const selected = day < c.startDate ? c.startDate : day > last ? last : day;
  const canCheck = !c.endedAt && today >= c.startDate && selected >= c.startDate && selected <= last;
  const done = c.checks[selected] ?? [];
  const missed = status === 'failed' ? firstMissedDay(c, today) : null;
  const gridFrom = startOfWeek(c.startDate);
  const gridTo = addDays(startOfWeek(endDate(c)), 6);
  const cells = rangeKeys(gridFrom, gridTo).map((d) => {
    const inside = d >= c.startDate && d <= endDate(c);
    return { date: d, status: inside && isDayComplete(c, d) ? ('done' as const) : undefined, scheduled: inside && d <= today, future: !inside || d > today };
  });
  const finished = completedDays(c);

  return (
    <Screen header={<ScreenHeader title={c.name} right={<IconButton icon="edit" label="Edit challenge" onPress={() => router.push(`/challenges/edit?id=${c.id}`)} />} />}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <ProgressRing value={finished / c.durationDays} color={c.color} label={`${finished} of ${c.durationDays} days complete`}>
          <AppText variant="bodyStrong">{finished}/{c.durationDays}</AppText>
        </ProgressRing>
        <View style={{ flex: 1, gap: 4 }}>
          <StatusBadge status={status} color={c.color} />
          <AppText variant="bodyStrong">
            {status === 'upcoming' ? `Starts ${formatDayShort(c.startDate)}` : status === 'completed' ? 'Challenge complete' : `Day ${dayNumber(c, today)} of ${c.durationDays}`}
          </AppText>
          <AppText variant="caption" tone="secondary">{formatDayShort(c.startDate)} – {formatDayShort(endDate(c))}{c.strict ? ' · strict' : ''}</AppText>
        </View>
      </Card>
      {c.description ? <AppText tone="secondary">{c.description}</AppText> : null}

      {missed ? (
        <View style={{ gap: spacing.sm }}>
          <Notice tone="warning" title="A day was missed" message={`${formatDayLong(missed)} wasn’t fully completed. Strict challenges start again from day 1. If you just forgot to tick, open that day below and fix it.`} />
          <Button label="Restart from today" icon="reset" onPress={() => setConfirm('restart')} />
        </View>
      ) : null}
      {status === 'completed' ? <Notice title="You did it" message={`You completed ${finished} of ${c.durationDays} days. Save it as a template to run it again later.`} /> : null}

      {today >= c.startDate && !c.endedAt ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <IconButton icon="chevronLeft" label="Previous day" variant="filled" size={36} disabled={selected <= c.startDate} onPress={() => setDay(addDays(selected, -1))} />
            <AppText variant="bodyStrong" align="center" style={{ flex: 1 }}>
              {selected === today ? 'Today' : formatDayLong(selected)} · Day {dayNumber(c, selected)}
            </AppText>
            <IconButton icon="chevronRight" label="Next day" variant="filled" size={36} disabled={selected >= last} onPress={() => setDay(addDays(selected, 1))} />
          </View>
          <ListGroup>
            {c.rules.map((r) => <RuleCheck key={r.id} text={r.text} done={done.includes(r.id)} color={c.color} disabled={!canCheck} onPress={() => toggleRule(c.id, selected, r.id)} />)}
          </ListGroup>
          {isDayComplete(c, selected) ? <AppText variant="caption" tone="accent" align="center">Day complete</AppText> : null}
        </>
      ) : null}

      <StatsCard items={[
        { value: String(challengeStreak(c, today)), label: 'Day streak' },
        { value: String(finished), label: 'Days complete' },
        { value: String(Math.max(0, c.durationDays - dayNumber(c, today))), label: 'Days left' },
      ]} />
      <SectionHeader title="Every day" />
      <Card style={{ alignItems: 'flex-start' }}>
        <Heatmap cells={cells} color={c.color} cell={c.durationDays > 120 ? 10 : c.durationDays > 60 ? 13 : 20} />
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Button label={saved ? 'Saved to your templates' : 'Save as a template'} icon="layers" variant="secondary" disabled={saved}
          onPress={() => { saveTemplate(c.name, c.description ?? `${c.durationDays}-day challenge`, { kind: 'challenge', data: { name: c.name, description: c.description ?? '', durationDays: c.durationDays, strict: c.strict, rules: c.rules.map((r) => r.text), color: c.color } }); setSaved(true); }} />
        {status !== 'ended' && status !== 'completed' && !missed ? <Button label="Restart from day 1" icon="reset" variant="ghost" onPress={() => setConfirm('restart')} /> : null}
        {status === 'active' || status === 'upcoming' || status === 'failed' ? <Button label="End this challenge" variant="ghost" onPress={() => setConfirm('end')} /> : null}
        {status === 'ended' || status === 'completed' ? <Button label="Do it again from today" icon="repeat" variant="secondary" onPress={() => { const n = restart(c.id, today); if (n) router.replace(`/challenges/challenge?id=${n.id}`); }} /> : null}
      </View>
      <AppText variant="caption" tone="tertiary">Ending or restarting keeps this attempt in your history.</AppText>

      <ConfirmDialog visible={confirm === 'restart'} title="Restart this challenge?" message="This attempt is kept in your history and a fresh one starts today from day 1." confirmLabel="Restart"
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); const n = restart(c.id, today); if (n) router.replace(`/challenges/challenge?id=${n.id}`); }} />
      <ConfirmDialog visible={confirm === 'end'} title="End this challenge?" message="It moves to your past challenges with its progress kept." confirmLabel="End challenge"
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); endChallenge(c.id); }} />
    </Screen>
  );
}
