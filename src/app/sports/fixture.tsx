import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Chip, ChipRow, DateField, FormScreen, ListGroup, ListRow, SectionHeader, SegmentedControl, Stepper, TextField, TimeField, Toggle } from '@/components';
import { usePlanner, useSports } from '@/state';
import { useNow } from '@/hooks/useToday';
import { formatDuration } from '@/utilities/dates';

export default function FixtureEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const sports = useSports((s) => s.sports);
  const existing = useSports((s) => s.fixtures.find((f) => f.id === id));
  const linkedEvent = usePlanner((s) => s.events.find((e) => e.id === existing?.plannerEventId));
  const { addFixture, updateFixture, deleteFixture } = useSports.getState();
  const [sportId, setSportId] = useState<string | null>(existing?.sportId ?? sports.find((s) => !s.archived)?.id ?? null);
  const [opponent, setOpponent] = useState(existing?.opponent ?? '');
  const [date, setDate] = useState(existing?.date ?? today);
  const [time, setTime] = useState<number | null>(existing?.time ?? null);
  const [venue, setVenue] = useState(existing?.venue ?? '');
  const [home, setHome] = useState<boolean | null>(existing?.home ?? null);
  const [toPlanner, setToPlanner] = useState(!!linkedEvent);
  const [length, setLength] = useState(linkedEvent ? linkedEvent.end - linkedEvent.start : 90);

  return (
    <FormScreen title={existing ? 'Edit fixture' : 'Add a fixture'} saveLabel="Save" fallback="/sports"
      onSave={() => {
        if (!opponent.trim()) return 'Who are you playing?';
        if (toPlanner && time === null) return 'Add a start time to put it in your planner.';
        if (toPlanner && time! + length > 24 * 60) return 'The game would run past midnight — shorten it or start earlier.';
        const sport = sports.find((s) => s.id === sportId);
        let plannerEventId = existing?.plannerEventId ?? null;
        const planner = usePlanner.getState();
        if (toPlanner && time !== null) {
          const ev = { title: `${sport ? sport.name + ': ' : ''}vs ${opponent.trim()}`, date, start: time, end: time + length, category: 'match' as const, kind: 'fixed' as const, recurrence: { type: 'none' as const }, until: null, travelBeforeMin: 0, travelAfterMin: 0, notes: venue.trim() || undefined };
          if (linkedEvent) planner.updateEvent(linkedEvent.id, ev);
          else plannerEventId = planner.addEvent(ev).id;
        } else if (!toPlanner && linkedEvent) {
          planner.deleteEvent(linkedEvent.id);
          plannerEventId = null;
        }
        const input = { sportId, opponent: opponent.trim(), date, time, venue: venue.trim() || undefined, home, plannerEventId };
        if (existing) updateFixture(existing.id, input);
        else addFixture(input);
      }}
      onDelete={existing ? () => { if (linkedEvent) usePlanner.getState().deleteEvent(linkedEvent.id); deleteFixture(existing.id); } : undefined}
      deleteTitle="Delete this fixture?" deleteMessage={linkedEvent ? 'Its planner event is removed too.' : undefined}>
      {sports.length ? (
        <>
          <SectionHeader title="Sport" />
          <ChipRow>{sports.filter((s) => !s.archived || s.id === sportId).map((s) => <Chip key={s.id} label={s.name} color={s.color} selected={sportId === s.id} onPress={() => setSportId(s.id)} />)}</ChipRow>
        </>
      ) : null}
      <TextField label="Opponent" value={opponent} onChangeText={setOpponent} placeholder="e.g. Eastside Eagles" maxLength={50} />
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      <TimeField label="Start time (optional)" value={time} onChange={setTime} />
      <TextField label="Venue (optional)" value={venue} onChangeText={setVenue} maxLength={60} />
      <SegmentedControl<'home' | 'away' | 'none'> options={[{ value: 'none', label: 'Not set' }, { value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }]} value={home === null ? 'none' : home ? 'home' : 'away'} onChange={(v) => setHome(v === 'none' ? null : v === 'home')} />
      <ListGroup>
        <ListRow title="Add to my planner" subtitle="Blocks the time so free-time suggestions avoid it" right={<Toggle value={toPlanner} onChange={setToPlanner} label="Add to my planner" />} />
      </ListGroup>
      {toPlanner ? <Stepper label="Game length" value={length} onChange={setLength} min={15} max={300} step={15} format={formatDuration} /> : null}
      {toPlanner && time === null ? <AppText variant="caption" tone="secondary">Add a start time above.</AppText> : null}
    </FormScreen>
  );
}
