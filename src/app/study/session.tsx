import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, DateField, FormScreen, SectionHeader, Stepper, TextField } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { SubjectPicker } from '@/features/study/parts';
import { formatDuration } from '@/utilities/dates';

export default function StudySessionEdit() {
  const { id, subject } = useLocalSearchParams<{ id?: string; subject?: string }>();
  const { today } = useNow();
  const subjects = useStudy((s) => s.subjects);
  const existing = useStudy((s) => s.sessions.find((x) => x.id === id));
  const { addSession, updateSession, deleteSession } = useStudy.getState();
  const [subjectId, setSubjectId] = useState<string | null>(existing?.subjectId ?? subject ?? subjects.find((s) => !s.archived)?.id ?? null);
  const [date, setDate] = useState(existing?.date ?? today);
  const [minutes, setMinutes] = useState(existing?.minutes ?? 30);
  const [note, setNote] = useState(existing?.note ?? '');

  return (
    <FormScreen title={existing ? 'Edit session' : 'Log study time'} saveLabel={existing ? 'Save changes' : 'Save session'} fallback="/study"
      onSave={() => {
        if (date > today) return 'You can’t log study for a future day.';
        if (minutes < 1) return 'Add at least one minute.';
        const input = { subjectId, date, minutes, note: note.trim() || undefined };
        if (existing) updateSession(existing.id, input);
        else addSession({ ...input, source: 'manual' });
      }}
      onDelete={existing ? () => deleteSession(existing.id) : undefined} deleteTitle="Delete this session?">
      <SectionHeader title="Subject" />
      {subjects.length ? <SubjectPicker subjects={subjects} value={subjectId} onChange={setSubjectId} /> : <AppText variant="caption" tone="secondary" onPress={() => router.push('/study/subject-edit')}>No subjects yet — <AppText variant="caption" tone="accent">add one</AppText>.</AppText>}
      <Stepper label="Duration" value={minutes} onChange={setMinutes} min={5} max={720} step={5} format={formatDuration} />
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. Chapter 4 practice questions" maxLength={120} />
    </FormScreen>
  );
}
