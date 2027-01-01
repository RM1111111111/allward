import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, ConfirmDialog, ProgressRing, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { useStudy } from '@/state';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { SubjectPicker } from '@/features/study/parts';
import { elapsedMs, formatClock } from '@/utilities/timer';
import { todayKey } from '@/utilities/dates';
import { PhoneLockSettings, PhoneLockStatus } from '@/features/focus/PhoneLockParts';
import { awayForSession } from '@/services/focusGuard';

export default function StudyTimer() {
  const { spacing, typography, colors } = useTheme();
  const subjects = useStudy((s) => s.subjects);
  const active = useStudy((s) => s.active);
  const { startTimer, pauseTimer, resumeTimer, setTimerSubject, clearTimer, addSession } = useStudy.getState();
  const [subjectId, setSubjectId] = useState<string | null>(subjects.find((s) => !s.archived)?.id ?? null);
  const [note, setNote] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const now = useTicker(!!active && active.timer.pausedAt === null);
  const elapsed = active ? elapsedMs(active.timer, now) : 0;
  const subject = subjects.find((s) => s.id === (active ? active.subjectId : subjectId));

  const finish = () => {
    if (!active) return;
    const minutes = Math.round(elapsedMs(active.timer, Date.now()) / 60_000);
    if (minutes < 1) return setMsg('Less than a minute so far — keep going, or discard.');
    addSession({ subjectId: active.subjectId, date: todayKey(new Date(active.timer.sessionStart)), minutes, note: note.trim() || undefined, source: 'timer', ...awayForSession(Date.now()) });
    clearTimer();
    router.replace('/study');
  };

  return (
    <Screen glow header={<ScreenHeader title="Study timer" />}
      footer={active ? (
        <View style={{ gap: spacing.sm }}>
          {msg ? <AppText variant="caption" tone="secondary" align="center">{msg}</AppText> : null}
          <Button label="Finish & save" icon="check" onPress={finish} />
          <Button label="Discard" variant="ghost" size="md" onPress={() => setConfirmDiscard(true)} />
        </View>
      ) : <Button label="Start" icon="play" onPress={() => { setMsg(null); startTimer(subjectId); }} />}>
      <View style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
        <ProgressRing value={active ? (elapsed % 3_600_000) / 3_600_000 : 0} size={240} stroke={10} color={subject?.color} label="Elapsed this hour">
          <AppText style={{ ...typography.stat, fontSize: 52, lineHeight: 58 }} accessibilityLabel={`Elapsed ${formatClock(elapsed)}`}>{formatClock(elapsed)}</AppText>
          <AppText tone="secondary">{active ? (active.timer.pausedAt ? 'Paused' : subject?.name ?? 'Studying') : 'Ready'}</AppText>
        </ProgressRing>
      </View>
      {active ? (
        <>
          <Button label={active.timer.pausedAt ? 'Resume' : 'Pause'} icon={active.timer.pausedAt ? 'play' : 'pause'} variant="secondary" onPress={() => (active.timer.pausedAt ? resumeTimer() : pauseTimer())} />
          <PhoneLockStatus now={now} paused={active.timer.pausedAt !== null} />
        </>
      ) : null}
      <SectionHeader title="Subject" />
      {subjects.length ? (
        <SubjectPicker subjects={subjects} value={active ? active.subjectId : subjectId} onChange={(id) => (active ? setTimerSubject(id) : setSubjectId(id))} />
      ) : (
        <AppText variant="caption" tone="secondary" onPress={() => router.push('/study/subject-edit')}>No subjects yet. <AppText variant="caption" tone="accent">Add one</AppText> to see time per subject.</AppText>
      )}
      {!active ? <PhoneLockSettings color={subject?.color} /> : null}
      {active ? <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="What did you work on?" maxLength={120} /> : null}
      <AppText variant="caption" tone="tertiary" style={{ color: colors.textTertiary }}>The timer keeps running if you leave this screen or close the app.</AppText>
      <ConfirmDialog visible={confirmDiscard} title="Discard this session?" message="The time won’t be saved." confirmLabel="Discard" destructive
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); clearTimer(); router.replace('/study'); }} />
    </Screen>
  );
}
