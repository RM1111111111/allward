import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, Chip, ChipRow, ComingLater, ConfirmDialog, Icon, ProgressRing, Screen, ScreenHeader, SectionHeader, StatsCard, Stepper, TextField } from '@/components';
import { useFocus } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { bestHour, completionRate, focusMinutesBetween, focusMinutesOn, focusStreak, focusWeek, remainingMs } from '@/features/focus/logic';
import { FOCUS_PRESETS } from '@/features/focus/types';
import { addDays, formatDayShort, formatDuration, formatTime, startOfWeek, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { elapsedMs, formatClock } from '@/utilities/timer';
import { formatPercent } from '@/utilities/format';
import { FEATURE_MAP } from '@/features/registry/features';
import { PhoneLockSettings, PhoneLockStatus } from '@/features/focus/PhoneLockParts';
import { absenceSummary, stayedRate } from '@/features/focus/lock';
import { awayForSession } from '@/services/focusGuard';

const FOCUS_COLOR = FEATURE_MAP.focus.color;

export default function Focus() {
  const { colors, spacing, typography } = useTheme();
  const { today } = useNow();
  const { sessions, active, focusMin, breakMin } = useFocus();
  const { setDurations, start, pause, resume, finishFocus, endBreak } = useFocus.getState();
  const [label, setLabel] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const now = useTicker(!!active && active.timer.pausedAt === null, 500);
  const elapsed = active ? elapsedMs(active.timer, now) : 0;
  const remaining = active ? remainingMs(active.plannedMin, elapsed) : focusMin * 60_000;

  // Complete phases automatically — also when returning to the app after the time ran out.
  useEffect(() => {
    if (!active || remaining > 0) return;
    if (active.phase === 'focus') finishFocus(true, true, awayForSession(Date.now()));
    else endBreak();
  }, [active, remaining, finishFocus, endBreak]);

  const ws = startOfWeek(today);
  const week = focusWeek(sessions, today);
  const max = Math.max(60, ...week.map((d) => d.minutes));
  const best = bestHour(sessions);
  const rate = completionRate(sessions);
  const stayed = stayedRate(sessions);
  const recent = [...sessions].sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1)).slice(0, 10);
  const isBreak = active?.phase === 'break';
  const ringColor = isBreak ? colors.textSecondary : FOCUS_COLOR;

  return (
    <Screen glow header={<ScreenHeader largeTitle="Focus" />}>
      <View style={{ alignItems: 'center', paddingVertical: spacing.md, gap: spacing.md }}>
        <ProgressRing value={active ? elapsed / (active.plannedMin * 60_000) : 0} size={250} stroke={10} color={ringColor} label="Session progress">
          <AppText variant="label" tone="secondary">{active ? (isBreak ? 'Break' : active.timer.pausedAt ? 'Paused' : 'Focus') : 'Ready'}</AppText>
          <AppText style={{ ...typography.stat, fontSize: 56, lineHeight: 62 }} accessibilityLabel={`${formatClock(remaining)} remaining`}>{formatClock(remaining)}</AppText>
          {active?.label ? <AppText tone="secondary" numberOfLines={1} style={{ maxWidth: 180 }}>{active.label}</AppText> : null}
        </ProgressRing>
      </View>

      {active ? (
        <View style={{ gap: spacing.sm }}>
          {isBreak ? (
            <Button label="Skip break" icon="skip" onPress={endBreak} />
          ) : (
            <>
              <Button label={active.timer.pausedAt ? 'Resume' : 'Pause'} icon={active.timer.pausedAt ? 'play' : 'pause'} onPress={() => (active.timer.pausedAt ? resume() : pause())} />
              <Button label="End session early" variant="ghost" size="md" onPress={() => setConfirmEnd(true)} />
            </>
          )}
          {!isBreak ? <PhoneLockStatus now={now} paused={active.timer.pausedAt !== null} /> : null}
        </View>
      ) : (
        <>
          <ChipRow>
            {FOCUS_PRESETS.map((p) => (
              <Chip key={p.focusMin} label={`${p.focusMin} / ${p.breakMin}`} selected={focusMin === p.focusMin && breakMin === p.breakMin} onPress={() => setDurations(p.focusMin, p.breakMin)} />
            ))}
          </ChipRow>
          <Card style={{ gap: spacing.md }}>
            <Stepper label="Focus" value={focusMin} onChange={(v) => setDurations(v, breakMin)} min={5} max={180} step={5} format={formatDuration} />
            <Stepper label="Break" value={breakMin} onChange={(v) => setDurations(focusMin, v)} min={0} max={60} step={5} format={(v) => (v ? formatDuration(v) : 'None')} />
          </Card>
          <TextField label="What are you working on? (optional)" value={label} onChangeText={setLabel} placeholder="e.g. Maths revision" maxLength={60} />
          <Button label="Start focus" icon="play" onPress={() => { start(label); setLabel(''); }} />
          <PhoneLockSettings color={FOCUS_COLOR} />
        </>
      )}

      <StatsCard items={[
        { value: formatDuration(focusMinutesOn(sessions, today)), label: 'Today' },
        { value: formatDuration(focusMinutesBetween(sessions, ws, addDays(ws, 6))), label: 'This week' },
        { value: String(focusStreak(sessions, today)), label: 'Day streak' },
      ]} />
      {sessions.length ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="label" tone="secondary">This week</AppText>
          <BarChart data={week.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.minutes / max, highlight: d.date === today }))} color={FOCUS_COLOR} />
          {best !== null ? <AppText variant="caption" tone="secondary">You focus most around {formatTime(best * 60)}.{rate !== null ? ` ${formatPercent(rate)} of sessions completed in full.` : ''}{stayed !== null ? ` You stayed in ALLWARD for ${formatPercent(stayed)} of them.` : ''}</AppText> : null}
        </Card>
      ) : null}

      {recent.length ? (
        <>
          <SectionHeader title="History" />
          <Card style={{ paddingVertical: spacing.sm }}>
            {recent.map((s) => (
              <Pressable key={s.id} onPress={() => router.push(`/focus/session?id=${s.id}`)} accessibilityRole="button" accessibilityLabel={`${s.label ?? 'Focus session'}, ${formatDuration(s.actualMin)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 })}>
                <Icon name={s.completed ? 'circleCheck' : 'circle'} size={18} color={s.completed ? FOCUS_COLOR : colors.textTertiary} />
                <View style={{ flex: 1 }}>
                  <AppText numberOfLines={1}>{s.label ?? 'Focus session'}</AppText>
                  {absenceSummary(s.leftCount, s.awayMin) ? <AppText variant="caption" tone="tertiary">{absenceSummary(s.leftCount, s.awayMin)}</AppText> : null}
                </View>
                <AppText variant="caption" tone="secondary">{formatDayShort(s.date)} {formatTime(new Date(s.startedAt).getHours() * 60 + new Date(s.startedAt).getMinutes())}</AppText>
                <AppText variant="bodyStrong" style={{ minWidth: 48, textAlign: 'right' }}>{formatDuration(s.actualMin)}</AppText>
              </Pressable>
            ))}
          </Card>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">The timer keeps running if you leave this screen, and the phone app notifies you when a session or break ends. Sessions ended early still count the minutes you did.</AppText>
      <ComingLater items={['Focus sounds']} />
      <ConfirmDialog visible={confirmEnd} title="End this session now?" message="The minutes you’ve done so far will be saved." confirmLabel="End session"
        onCancel={() => setConfirmEnd(false)} onConfirm={() => { setConfirmEnd(false); finishFocus(false, false, awayForSession(Date.now())); }} />
    </Screen>
  );
}
