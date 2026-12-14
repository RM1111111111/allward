import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { DateField, FormScreen, Stepper, TextField } from '@/components';
import { useBusiness } from '@/state';
import { useNow } from '@/hooks/useToday';
import { formatDuration } from '@/utilities/dates';

export default function WorkSessionEdit() {
  const { id, project } = useLocalSearchParams<{ id?: string; project?: string }>();
  const { today } = useNow();
  const existing = useBusiness((s) => s.sessions.find((x) => x.id === id));
  const projectId = existing?.projectId ?? project ?? '';
  const proj = useBusiness((s) => s.projects.find((p) => p.id === projectId));
  const { addSession, updateSession, deleteSession } = useBusiness.getState();
  const [minutes, setMinutes] = useState(existing?.minutes ?? 60);
  const [date, setDate] = useState(existing?.date ?? today);
  const [note, setNote] = useState(existing?.note ?? '');
  return (
    <FormScreen title={existing ? 'Edit work session' : 'Log work time'} saveLabel="Save" fallback={projectId ? `/business/project?id=${projectId}` : '/business'}
      onSave={() => {
        if (!proj) return 'This project no longer exists.';
        if (date > today) return 'You can’t log time for a future day.';
        const input = { minutes, date, note: note.trim() || undefined };
        if (existing) updateSession(existing.id, input);
        else addSession({ ...input, projectId });
      }}
      onDelete={existing ? () => deleteSession(existing.id) : undefined} deleteTitle="Delete this work session?">
      <Stepper label="Time worked" value={minutes} onChange={setMinutes} min={15} max={960} step={15} format={formatDuration} />
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      <TextField label="What did you work on? (optional)" value={note} onChangeText={setNote} maxLength={80} />
    </FormScreen>
  );
}
