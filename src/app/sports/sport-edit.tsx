import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Chip, ChipRow, ColorSwatches, FormScreen, ListGroup, ListRow, SectionHeader, TextField, Toggle } from '@/components';
import { useSports } from '@/state';
import { TRACKER_COLORS } from '@/theme/tokens';

const SUGGESTIONS = ['Football', 'Soccer', 'Basketball', 'Netball', 'Cricket', 'Rugby', 'AFL', 'Tennis', 'Running', 'Swimming', 'Cycling', 'Volleyball', 'Hockey', 'Boxing', 'Martial arts'];

export default function SportEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useSports((s) => s.sports.find((x) => x.id === id));
  const count = useSports((s) => s.sports.length);
  const { addSport, updateSport, deleteSport } = useSports.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[(count + 4) % TRACKER_COLORS.length]);
  const [team, setTeam] = useState(existing?.team ?? '');
  const [position, setPosition] = useState(existing?.position ?? '');
  const [archived, setArchived] = useState(existing?.archived ?? false);
  return (
    <FormScreen title={existing ? 'Edit sport' : 'Add a sport'} saveLabel={existing ? 'Save changes' : 'Add sport'} fallback="/sports"
      onSave={() => {
        if (!name.trim()) return 'Name the sport.';
        const input = { name: name.trim(), color, team: team.trim() || undefined, position: position.trim() || undefined, archived };
        if (existing) updateSport(existing.id, input);
        else addSport(input);
      }}
      onDelete={existing ? () => deleteSport(existing.id) : undefined} deleteTitle="Delete this sport?" deleteMessage="Its sessions and fixtures are kept without a sport.">
      <TextField label="Sport" value={name} onChangeText={setName} placeholder="e.g. Basketball" maxLength={40} />
      {!existing ? <ChipRow>{SUGGESTIONS.map((s) => <Chip key={s} label={s} selected={name === s} onPress={() => setName(s)} />)}</ChipRow> : null}
      <TextField label="Team or club (optional)" value={team} onChangeText={setTeam} maxLength={50} />
      <TextField label="Position (optional)" value={position} onChangeText={setPosition} maxLength={40} />
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      {existing ? <ListGroup><ListRow title="Archived" subtitle="Hide from pickers; history is kept" right={<Toggle value={archived} onChange={setArchived} label="Archived" />} /></ListGroup> : null}
    </FormScreen>
  );
}
