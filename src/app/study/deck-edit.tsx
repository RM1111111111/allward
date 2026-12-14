import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { FormScreen, SectionHeader, TextField } from '@/components';
import { useStudy } from '@/state';
import { SubjectPicker } from '@/features/study/parts';

export default function DeckEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const subjects = useStudy((s) => s.subjects);
  const existing = useStudy((s) => s.decks.find((x) => x.id === id));
  const { addDeck, updateDeck, deleteDeck } = useStudy.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [subjectId, setSubjectId] = useState<string | null>(existing?.subjectId ?? null);
  return (
    <FormScreen title={existing ? 'Edit deck' : 'New deck'} saveLabel={existing ? 'Save changes' : 'Create deck'} fallback="/study"
      onSave={() => {
        if (!name.trim()) return 'Give the deck a name.';
        if (existing) updateDeck(existing.id, { name: name.trim(), subjectId });
        else { const d = addDeck({ name, subjectId }); setTimeout(() => router.push(`/study/deck?id=${d.id}`), 0); }
      }}
      onDelete={existing ? () => deleteDeck(existing.id) : undefined} deleteTitle="Delete this deck?" deleteMessage="All of its cards will be deleted too.">
      <TextField label="Deck name" value={name} onChangeText={setName} placeholder="e.g. Biology – cell structure" maxLength={60} autoFocus={!existing} />
      {subjects.length ? <><SectionHeader title="Subject" /><SubjectPicker subjects={subjects} value={subjectId} onChange={setSubjectId} /></> : null}
    </FormScreen>
  );
}
