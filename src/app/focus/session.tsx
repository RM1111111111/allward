import React, { useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { FormScreen, Stepper, TextField } from '@/components';
import { useFocus } from '@/state';
import { formatDuration } from '@/utilities/dates';

export default function FocusSessionEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useFocus((st) => st.sessions.find((x) => x.id === id));
  const { updateSession, deleteSession } = useFocus.getState();
  const [label, setLabel] = useState(s?.label ?? '');
  const [minutes, setMinutes] = useState(s?.actualMin ?? 25);
  if (!s) return <Redirect href="/focus" />;
  return (
    <FormScreen title="Focus session" saveLabel="Save changes" fallback="/focus"
      onSave={() => { updateSession(s.id, { label: label.trim() || undefined, actualMin: minutes }); }}
      onDelete={() => deleteSession(s.id)} deleteTitle="Delete this session?">
      <TextField label="Label" value={label} onChangeText={setLabel} placeholder="What you worked on" maxLength={60} />
      <Stepper label="Minutes focused" value={minutes} onChange={setMinutes} min={1} max={600} step={1} format={formatDuration} />
    </FormScreen>
  );
}
