import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, DateField, FormScreen, NumberField, RatingPicker, TextField } from '@/components';
import { useFinances, useTrackers } from '@/state';
import { useNow } from '@/hooks/useToday';
import { validateEntry } from '@/features/trackers/logic';
import { currencySymbol } from '@/utilities/format';

export default function TrackerEntryScreen() {
  const { tracker: trackerId, id, date } = useLocalSearchParams<{ tracker?: string; id?: string; date?: string }>();
  const { today } = useNow();
  const existing = useTrackers((s) => s.entries.find((e) => e.id === id));
  const t = useTrackers((s) => s.trackers.find((x) => x.id === (existing?.trackerId ?? trackerId)));
  const currency = useFinances((s) => s.currency);
  const { addEntry, updateEntry, deleteEntry } = useTrackers.getState();
  const initial = existing?.value ?? null;
  const [value, setValue] = useState<number | null>(initial === null ? null : t?.type === 'money' ? initial / 100 : initial);
  const [text, setText] = useState(existing?.text ?? '');
  const [day, setDay] = useState<string | null>(existing?.date ?? date ?? today);
  if (!t) {
    return <FormScreen title="Log entry" saveLabel="Back" fallback="/trackers" onSave={() => null}><AppText tone="secondary">This tracker no longer exists.</AppText></FormScreen>;
  }
  return (
    <FormScreen title={existing ? `Edit ${t.name}` : `Log ${t.name}`} saveLabel="Save" fallback={`/trackers/tracker?id=${t.id}`}
      onSave={() => {
        if (!day) return 'Choose a date.';
        if (day > today) return 'You can’t log a future date.';
        const v = t.type === 'checkbox' ? 1 : t.type === 'text' ? null : value;
        const err = validateEntry(t, v, text);
        if (err) return err;
        const stored = v === null ? null : t.type === 'money' ? Math.round(v * 100) : v;
        const input = { trackerId: t.id, date: day, value: stored, text: text.trim() || undefined };
        if (existing) updateEntry(existing.id, input);
        else addEntry(input);
      }}
      onDelete={existing ? () => deleteEntry(existing.id) : undefined} deleteTitle="Delete this entry?">
      {t.type === 'number' ? <NumberField label={t.unit ? `Amount (${t.unit})` : 'Amount'} value={value} onChange={setValue} /> : null}
      {t.type === 'duration' ? <NumberField label="Minutes" value={value} onChange={setValue} decimals={0} max={1440} /> : null}
      {t.type === 'money' ? <NumberField label="Amount" value={value} onChange={setValue} prefix={currencySymbol(currency)} decimals={2} /> : null}
      {t.type === 'rating' ? <RatingPicker label="Rating" value={value} onChange={setValue} lowLabel="Low" highLabel="High" color={t.color} /> : null}
      {t.type === 'checkbox' ? <AppText tone="secondary">Saving marks this day as done.</AppText> : null}
      <DateField label="Date" value={day} onChange={setDay} />
      <TextField label={t.type === 'text' ? 'Note' : 'Note (optional)'} value={text} onChangeText={setText} multiline maxLength={500} placeholder={t.type === 'text' ? 'Write a short note' : 'Anything to remember?'} />
    </FormScreen>
  );
}
