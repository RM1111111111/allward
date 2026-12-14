import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Chip, ChipRow, DateField, FormScreen, ListGroup, ListRow, RatingPicker, SectionHeader, TextField, Toggle } from '@/components';
import { useRecovery } from '@/state';
import { useNow } from '@/hooks/useToday';
import { checkInFor } from '@/features/recovery/logic';
import { BODY_AREAS } from '@/features/recovery/types';
import { FEATURE_MAP } from '@/features/registry/features';

export default function CheckInEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const checkIns = useRecovery((s) => s.checkIns);
  const existing = checkIns.find((c) => c.id === id);
  const { saveCheckIn, deleteCheckIn } = useRecovery.getState();
  const [date, setDate] = useState(existing?.date ?? today);
  const [soreness, setSoreness] = useState<number | null>(existing?.soreness ?? null);
  const [fatigue, setFatigue] = useState<number | null>(existing?.fatigue ?? null);
  const [energy, setEnergy] = useState<number | null>(existing?.energy ?? null);
  const [mood, setMood] = useState<number | null>(existing?.mood ?? null);
  const [restDay, setRestDay] = useState(existing?.restDay ?? false);
  const [places, setPlaces] = useState<string[]>(existing?.sorePlaces ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const color = FEATURE_MAP.recovery.color;
  const clash = !existing && checkInFor(checkIns, date);

  return (
    <FormScreen title={existing ? 'Edit check-in' : 'Daily check-in'} saveLabel="Save check-in" fallback="/recovery"
      onSave={() => {
        if (!soreness || !fatigue || !energy) return 'Rate soreness, fatigue and energy.';
        if (date > today) return 'You can’t check in for a future day.';
        saveCheckIn({ date, soreness, fatigue, energy, mood, restDay, sorePlaces: places, notes: notes.trim() || undefined }, existing?.id);
      }}
      onDelete={existing ? () => deleteCheckIn(existing.id) : undefined} deleteTitle="Delete this check-in?">
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      {clash ? <AppText variant="caption" tone="secondary">You already checked in that day — saving replaces it.</AppText> : null}
      <RatingPicker label="Muscle soreness" value={soreness} onChange={setSoreness} lowLabel="None" highLabel="Very sore" color={color} />
      <RatingPicker label="Fatigue" value={fatigue} onChange={setFatigue} lowLabel="Fresh" highLabel="Exhausted" color={color} />
      <RatingPicker label="Energy" value={energy} onChange={setEnergy} lowLabel="Flat" highLabel="Full of energy" color={color} />
      <RatingPicker label="Stress (optional)" value={mood} onChange={setMood} lowLabel="Very stressed" highLabel="Calm" color={color} />
      <ListGroup>
        <ListRow title="Rest day" subtitle="No hard training today" right={<Toggle value={restDay} onChange={setRestDay} label="Rest day" />} />
      </ListGroup>
      <SectionHeader title="Where are you sore?" />
      <ChipRow>
        {BODY_AREAS.map((a) => <Chip key={a} label={a} selected={places.includes(a)} onPress={() => setPlaces((p) => (p.includes(a) ? p.filter((x) => x !== a) : [...p, a]))} />)}
      </ChipRow>
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={200} placeholder="Anything worth remembering" />
    </FormScreen>
  );
}
