import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ConfirmDialog, DateField, IconButton, Notice, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField, TimeField, WeekdayPicker } from '@/components';
import { goBack } from '@/components/ScreenHeader';
import { computeAvailability, describeRecurrence, validateEventInput } from '@/features/planner/logic';
import { CATEGORY_META, type EventCategory, type Recurrence } from '@/features/planner/types';
import { usePlanner, usePreferences } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { weekday } from '@/utilities/dates';
import { EVENT_REMINDER_OPTIONS } from '@/features/reminders/logic';
import { ReminderHint } from '@/features/reminders/ReminderHint';
import { ensureNotificationPermission } from '@/services/reminders';

type RType = Recurrence['type'];

export default function EventEdit() {
  const params = useLocalSearchParams<{ id?: string; date?: string; start?: string; end?: string; weekly?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const existing = usePlanner((s) => s.events.find((e) => e.id === params.id));
  const events = usePlanner((s) => s.events);
  const add = usePlanner((s) => s.addEvent);
  const update = usePlanner((s) => s.updateEvent);
  const remove = usePlanner((s) => s.deleteEvent);
  const prefs = usePreferences((s) => s.schedule);

  const initialDate = existing?.date ?? params.date ?? today;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [category, setCategory] = useState<EventCategory>(existing?.category ?? (params.weekly ? 'school' : 'personal'));
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState<number | null>(existing?.start ?? (params.start ? Number(params.start) : 16 * 60));
  const [end, setEnd] = useState<number | null>(existing?.end ?? (params.end ? Number(params.end) : 17 * 60));
  const [kind, setKind] = useState<'fixed' | 'flexible'>(existing?.kind ?? 'fixed');
  const [rtype, setRtype] = useState<RType>(existing?.recurrence.type ?? (params.weekly ? 'weekly' : 'none'));
  const [days, setDays] = useState<number[]>(existing?.recurrence.type === 'weekly' ? existing.recurrence.days : params.weekly ? [1, 2, 3, 4, 5] : [weekday(initialDate)]);
  const [until, setUntil] = useState<string | null>(existing?.until ?? null);
  const [before, setBefore] = useState(String(existing?.travelBeforeMin ?? 0));
  const [after, setAfter] = useState(String(existing?.travelAfterMin ?? 0));
  const [reminder, setReminder] = useState<number | null>(existing ? existing.reminderMin ?? null : null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const recurrence: Recurrence = rtype === 'none' ? { type: 'none' } : rtype === 'daily' ? { type: 'daily' } : { type: 'weekly', days };
  const draft = { title, date, start: start ?? 0, end: end ?? 0, category, kind, recurrence, until: rtype === 'none' ? null : until, travelBeforeMin: Number(before) || 0, travelAfterMin: Number(after) || 0, reminderMin: reminder, notes: notes.trim() || undefined };

  // Live conflict preview against the user's other commitments on the chosen date.
  const others = events.filter((e) => e.id !== existing?.id);
  const preview = start !== null && end !== null && end > start ? computeAvailability([...others, { ...draft, id: '__draft', createdAt: '' }], date, prefs) : null;
  const clashes = preview?.conflicts.filter((c) => c.a.event.id === '__draft' || c.b.event.id === '__draft') ?? [];

  const save = () => {
    const travelOk = /^\d*$/.test(before) && /^\d*$/.test(after);
    const err = !travelOk ? 'Travel buffers must be whole minutes.' : validateEventInput({ ...draft, start, end });
    if (err) return setError(err);
    if (existing) update(existing.id, draft);
    else add(draft);
    if (reminder !== null) void ensureNotificationPermission();
    goBack('/planner');
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? 'Edit event' : 'New event'} right={existing ? <IconButton icon="trash" label="Delete event" onPress={() => setConfirm(true)} /> : undefined} />}
      footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label={existing ? 'Save changes' : 'Add to planner'} onPress={save} /></View>}
    >
      <TextField label="Title" value={title} onChangeText={(t) => { setTitle(t); setError(null); }} placeholder="e.g. Football training" maxLength={80} autoFocus={!existing} />
      <SectionHeader title="Type" />
      <ChipRow>
        {(Object.keys(CATEGORY_META) as EventCategory[]).map((c) => (
          <Chip key={c} label={CATEGORY_META[c].label} selected={category === c} color={CATEGORY_META[c].color} onPress={() => setCategory(c)} />
        ))}
      </ChipRow>
      <DateField label={rtype === 'none' ? 'Date' : 'Starts on'} value={date} onChange={(d) => d && setDate(d)} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><TimeField label="Start" value={start} onChange={setStart} /></View>
        <View style={{ flex: 1 }}><TimeField label="End" value={end} onChange={setEnd} /></View>
      </View>
      {clashes.length ? (
        <Notice tone="warning" icon="warning" title="Schedule conflict" message={`Overlaps ${clashes.map((c) => (c.a.event.id === '__draft' ? c.b.event.title : c.a.event.title)).join(', ')} on this date. You can still save it.`} />
      ) : null}
      <SegmentedControl value={kind} onChange={setKind} options={[{ value: 'fixed', label: 'Fixed', icon: 'lock' }, { value: 'flexible', label: 'Flexible', icon: 'repeat' }]} />
      <AppText variant="caption" tone="tertiary">{kind === 'fixed' ? 'Fixed commitments never move (school, training, work).' : 'Flexible items can be moved when ALLWARD suggests a better plan (from the AI scheduling update).'}</AppText>

      <SectionHeader title="Repeat" />
      <SegmentedControl value={rtype} onChange={setRtype} options={[{ value: 'none', label: 'Once' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }]} />
      {rtype === 'weekly' ? <WeekdayPicker value={days} onChange={setDays} /> : null}
      {rtype !== 'none' ? <DateField label="Ends (optional)" value={until} onChange={setUntil} allowClear placeholder="Never" /> : null}
      {existing && existing.recurrence.type !== 'none' ? <AppText variant="caption" tone="tertiary">Changes apply to every occurrence ({describeRecurrence(existing)}).</AppText> : null}

      <SectionHeader title="Travel buffers (minutes)" />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><TextField label="Before" value={before} onChangeText={setBefore} keyboardType="number-pad" maxLength={3} /></View>
        <View style={{ flex: 1 }}><TextField label="After" value={after} onChangeText={setAfter} keyboardType="number-pad" maxLength={3} /></View>
      </View>
      <SectionHeader title="Reminder" />
      <ChipRow>
        {EVENT_REMINDER_OPTIONS.map((o) => (
          <Chip key={String(o.value)} label={o.label} selected={reminder === o.value} onPress={() => setReminder(o.value)} />
        ))}
      </ChipRow>
      {reminder !== null ? (
        <ReminderHint minute={start === null ? null : start - draft.travelBeforeMin - reminder} category="planner"
          info={draft.travelBeforeMin > 0 ? `You’ll be reminded ${reminder === 0 ? 'when it’s time to leave' : `${reminder} min before you need to leave`}.` : 'Sent as a phone notification.'} />
      ) : null}
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />
      <ConfirmDialog visible={confirm} title="Delete this event?" message={existing?.recurrence.type !== 'none' ? 'This deletes every occurrence in the series.' : undefined} confirmLabel="Delete" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); if (existing) remove(existing.id); router.back(); }} />
    </Screen>
  );
}
