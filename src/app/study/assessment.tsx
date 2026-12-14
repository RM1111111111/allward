import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Chip, ChipRow, DateField, FormScreen, ListGroup, ListRow, NumberField, SectionHeader, TextField, Toggle } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { SubjectPicker } from '@/features/study/parts';
import { validateAssessment } from '@/features/study/logic';
import { ASSESSMENT_KINDS, type AssessmentKind } from '@/features/study/types';
import { addDays } from '@/utilities/dates';
import { formatPercent } from '@/utilities/format';

export default function AssessmentEdit() {
  const { id, subject } = useLocalSearchParams<{ id?: string; subject?: string }>();
  const { today } = useNow();
  const subjects = useStudy((s) => s.subjects);
  const existing = useStudy((s) => s.assessments.find((x) => x.id === id));
  const { addAssessment, updateAssessment, deleteAssessment } = useStudy.getState();
  const [title, setTitle] = useState(existing?.title ?? '');
  const [kind, setKind] = useState<AssessmentKind>(existing?.kind ?? 'assignment');
  const [subjectId, setSubjectId] = useState<string | null>(existing?.subjectId ?? subject ?? null);
  const [due, setDue] = useState(existing?.due ?? addDays(today, 7));
  const [done, setDone] = useState(existing?.done ?? false);
  const [score, setScore] = useState<number | null>(existing?.score ?? null);
  const [outOf, setOutOf] = useState<number | null>(existing?.outOf ?? null);
  const [weight, setWeight] = useState<number | null>(existing?.weight ?? null);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const ratio = score !== null && outOf ? score / outOf : null;

  return (
    <FormScreen title={existing ? 'Edit' : 'New assessment'} saveLabel={existing ? 'Save changes' : 'Add'} fallback="/study"
      onSave={() => {
        const err = validateAssessment({ title, score, outOf, weight });
        if (err) return err;
        const input = { title, kind, subjectId, due, done: done || score !== null, score, outOf, weight, notes: notes.trim() || undefined };
        if (existing) updateAssessment(existing.id, input);
        else addAssessment(input);
      }}
      onDelete={existing ? () => deleteAssessment(existing.id) : undefined} deleteTitle="Delete this assessment?">
      <TextField label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Essay on WWI" maxLength={80} autoFocus={!existing} />
      <ChipRow>{ASSESSMENT_KINDS.map((k) => <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />)}</ChipRow>
      <SectionHeader title="Subject" />
      <SubjectPicker subjects={subjects} value={subjectId} onChange={setSubjectId} />
      <DateField label="Due date" value={due} onChange={(d) => d && setDue(d)} />
      <ListGroup><ListRow title="Completed" right={<Toggle value={done} onChange={setDone} label="Completed" />} /></ListGroup>
      <SectionHeader title="Result (optional)" />
      <NumberField label="Mark received" value={score} onChange={setScore} placeholder="e.g. 42" />
      <NumberField label="Out of" value={outOf} onChange={setOutOf} placeholder="e.g. 50" />
      {ratio !== null ? <AppText tone="secondary">= {formatPercent(ratio)}</AppText> : null}
      <NumberField label="Weight toward final grade (%)" value={weight} onChange={setWeight} placeholder="e.g. 20" hint="Used to calculate a weighted average when every result has a weight." decimals={1} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="Topics, requirements, feedback…" />
    </FormScreen>
  );
}
