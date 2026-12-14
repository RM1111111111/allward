import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ColorSwatches, FormScreen, SectionHeader, Stepper, TextField, Toggle, ListRow, ListGroup } from '@/components';
import { useStudy } from '@/state';
import { TRACKER_COLORS } from '@/theme/tokens';
import { formatDuration } from '@/utilities/dates';

export default function SubjectEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useStudy((s) => s.subjects.find((x) => x.id === id));
  const count = useStudy((s) => s.subjects.length);
  const { addSubject, updateSubject, deleteSubject } = useStudy.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[(count + 2) % TRACKER_COLORS.length]);
  const [hasTarget, setHasTarget] = useState(existing?.weeklyTargetMin != null);
  const [target, setTarget] = useState(existing?.weeklyTargetMin ?? 180);
  const [archived, setArchived] = useState(existing?.archived ?? false);

  return (
    <FormScreen title={existing ? 'Edit subject' : 'New subject'} saveLabel={existing ? 'Save changes' : 'Add subject'} fallback="/study"
      onSave={() => {
        if (!name.trim()) return 'Give the subject a name.';
        const input = { name, color, weeklyTargetMin: hasTarget ? target : null, archived };
        if (existing) updateSubject(existing.id, input);
        else addSubject(input);
      }}
      onDelete={existing ? () => deleteSubject(existing.id) : undefined} deleteTitle="Delete this subject?"
      deleteMessage="Its study sessions, assessments and decks are kept and moved to “No subject”.">
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Chemistry" maxLength={40} autoFocus={!existing} />
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      <ListGroup>
        <ListRow title="Weekly study target" subtitle={hasTarget ? formatDuration(target) + ' a week' : 'Off'} right={<Toggle value={hasTarget} onChange={setHasTarget} label="Weekly study target" />} />
      </ListGroup>
      {hasTarget ? <Stepper label="Target per week" value={target} onChange={setTarget} min={15} max={3000} step={15} format={formatDuration} /> : null}
      {existing ? <ListGroup><ListRow title="Archived" subtitle="Hide from pickers; history is kept" right={<Toggle value={archived} onChange={setArchived} label="Archived" />} /></ListGroup> : null}
    </FormScreen>
  );
}
