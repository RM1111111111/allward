import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Card, DateField, FormScreen, RatingPicker, Stepper, TextField, TimeField } from '@/components';
import { usePreferences, useSleep } from '@/state';
import { useNow } from '@/hooks/useToday';
import { logFor, sleepDuration, validateSleep } from '@/features/sleep/logic';
import { formatDuration } from '@/utilities/dates';
import { FEATURE_MAP } from '@/features/registry/features';

export default function SleepLogEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const logs = useSleep((s) => s.logs);
  const existing = logs.find((l) => l.id === id);
  const schedule = usePreferences((s) => s.schedule);
  const { saveLog, deleteLog } = useSleep.getState();
  const [date, setDate] = useState(existing?.date ?? today);
  const [bed, setBed] = useState<number | null>(existing?.bedMin ?? schedule.sleepStart);
  const [wake, setWake] = useState<number | null>(existing?.wakeMin ?? schedule.wake);
  const [quality, setQuality] = useState<number | null>(existing?.quality ?? null);
  const [awakenings, setAwakenings] = useState(existing?.awakenings ?? 0);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const clash = !existing && logFor(logs, date);
  const valid = bed !== null && wake !== null && !validateSleep({ bedMin: bed, wakeMin: wake });

  return (
    <FormScreen title={existing ? 'Edit sleep' : 'Log sleep'} saveLabel="Save" fallback="/sleep"
      onSave={() => {
        const err = validateSleep({ bedMin: bed, wakeMin: wake });
        if (err) return err;
        if (date > today) return 'You can’t log a future night.';
        saveLog({ date, bedMin: bed!, wakeMin: wake!, quality, awakenings, notes: notes.trim() || undefined }, existing?.id);
      }}
      onDelete={existing ? () => deleteLog(existing.id) : undefined} deleteTitle="Delete this sleep log?">
      <DateField label="Morning you woke up" value={date} onChange={(d) => d && setDate(d)} />
      {clash ? <AppText variant="caption" tone="secondary">You already logged this morning — saving replaces it.</AppText> : null}
      <TimeField label="Went to bed" value={bed} onChange={setBed} />
      <TimeField label="Woke up" value={wake} onChange={setWake} />
      {valid ? <Card><AppText variant="label" tone="secondary">Time asleep</AppText><AppText variant="title">{formatDuration(sleepDuration(bed!, wake!))}</AppText></Card> : null}
      <RatingPicker label="How well did you sleep?" value={quality} onChange={setQuality} lowLabel="Poorly" highLabel="Great" color={FEATURE_MAP.sleep.color} />
      <Stepper label="Times woken up" value={awakenings} onChange={setAwakenings} min={0} max={20} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="e.g. Late coffee, noisy room" maxLength={200} />
    </FormScreen>
  );
}
