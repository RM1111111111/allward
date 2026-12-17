import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ColorSwatches, ConfirmDialog, DateField, IconButton, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField, TimeField, Toggle, WeekdayPicker } from '@/components';
import { goBack } from '@/components/ScreenHeader';
import { validateHabitInput } from '@/features/habits/logic';
import type { HabitFrequency, Routine } from '@/features/habits/types';
import { useHabits } from '@/state';
import { ReminderHint } from '@/features/reminders/ReminderHint';
import { ensureNotificationPermission } from '@/services/reminders';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { TRACKER_COLORS } from '@/theme/tokens';

type FreqType = HabitFrequency['type'];

export default function HabitEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const existing = useHabits((s) => s.habits.find((h) => h.id === id));
  const add = useHabits((s) => s.addHabit);
  const update = useHabits((s) => s.updateHabit);
  const remove = useHabits((s) => s.deleteHabit);

  const [name, setName] = useState(existing?.name ?? '');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[0]);
  const [freqType, setFreqType] = useState<FreqType>(existing?.frequency.type ?? 'daily');
  const [days, setDays] = useState<number[]>(existing?.frequency.type === 'weekdays' ? existing.frequency.days : [1, 2, 3, 4, 5]);
  const [count, setCount] = useState<number>(existing?.frequency.type === 'timesPerWeek' ? existing.frequency.count : 3);
  const [routine, setRoutine] = useState<Routine>(existing?.routine ?? 'anytime');
  const [reminderOn, setReminderOn] = useState(existing?.reminderMin != null);
  const [reminder, setReminder] = useState<number | null>(existing?.reminderMin ?? 8 * 60);
  const [startDate, setStartDate] = useState(existing?.startDate ?? today);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const frequency: HabitFrequency = freqType === 'daily' ? { type: 'daily' } : freqType === 'weekdays' ? { type: 'weekdays', days } : { type: 'timesPerWeek', count };

  const save = () => {
    const err = validateHabitInput({ name, frequency }) ?? (reminderOn && reminder === null ? 'Enter a valid reminder time.' : null);
    if (err) return setError(err);
    const input = { name, color, frequency, routine, reminderMin: reminderOn ? reminder : null, startDate, notes: notes.trim() || undefined };
    if (existing) update(existing.id, input);
    else add(input);
    if (input.reminderMin !== null) void ensureNotificationPermission();
    goBack('/habits');
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? 'Edit habit' : 'New habit'} right={existing ? <IconButton icon="trash" label="Delete habit" onPress={() => setConfirm(true)} /> : undefined} />}
      footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label={existing ? 'Save changes' : 'Create habit'} onPress={save} /></View>}
    >
      <TextField label="Name" value={name} onChangeText={(t) => { setName(t); setError(null); }} placeholder="e.g. Read 20 pages" maxLength={60} autoFocus={!existing} />
      <SectionHeader title="Frequency" />
      <SegmentedControl value={freqType} onChange={setFreqType} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekdays', label: 'Specific days' }, { value: 'timesPerWeek', label: 'Per week' }]} />
      {freqType === 'weekdays' ? <WeekdayPicker value={days} onChange={setDays} /> : null}
      {freqType === 'timesPerWeek' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl }}>
          <IconButton icon="minus" label="Fewer times" variant="filled" onPress={() => setCount((c) => Math.max(1, c - 1))} />
          <AppText variant="title">{count}× <AppText tone="secondary">a week</AppText></AppText>
          <IconButton icon="plus" label="More times" variant="filled" onPress={() => setCount((c) => Math.min(7, c + 1))} />
        </View>
      ) : null}
      <AppText variant="caption" tone="tertiary">Need a break? Mark any day as a rest day from the habit’s page — it won’t break your streak.</AppText>
      <SectionHeader title="Routine" />
      <ChipRow>
        {(['morning', 'afternoon', 'evening', 'anytime'] as Routine[]).map((r) => (
          <Chip key={r} label={r === 'anytime' ? 'Any time' : r[0].toUpperCase() + r.slice(1)} selected={routine === r} onPress={() => setRoutine(r)} />
        ))}
      </ChipRow>
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">Reminder</AppText>
          <AppText variant="caption" tone="tertiary">A phone notification on days it’s due — skipped once you’ve checked it off.</AppText>
        </View>
        <Toggle value={reminderOn} onChange={setReminderOn} label="Reminder" />
      </View>
      {reminderOn ? <TimeField label="Reminder time" value={reminder} onChange={setReminder} /> : null}
      {reminderOn ? <ReminderHint minute={reminder} category="habits" info="You’ll get it on days this habit is due." /> : null}
      <DateField label="Start date" value={startDate} onChange={(d) => d && setStartDate(d)} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Why this habit matters to you" />
      <ConfirmDialog
        visible={confirm}
        title="Delete this habit?"
        message="Its completion history will be permanently deleted. Goals linked to it will be archived. To keep history, archive it instead."
        confirmLabel="Delete habit"
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={() => { setConfirm(false); if (existing) remove(existing.id); router.replace('/habits'); }}
      />
    </Screen>
  );
}
