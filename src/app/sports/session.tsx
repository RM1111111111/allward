import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Card, Chip, ChipRow, DateField, FormScreen, NumberField, RatingPicker, SectionHeader, SegmentedControl, Stepper, TextField } from '@/components';
import { useSports } from '@/state';
import { useNow } from '@/hooks/useToday';
import { inferResult, sessionLoad, validateSession } from '@/features/sports/logic';
import { SESSION_KINDS, type MatchResult, type SportSessionKind } from '@/features/sports/types';
import { formatDuration } from '@/utilities/dates';
import { FEATURE_MAP } from '@/features/registry/features';

const RPE_HINT = ['', 'Very easy', 'Easy', 'Moderate', 'Somewhat hard', 'Hard', 'Hard', 'Very hard', 'Very hard', 'Extremely hard', 'Maximal'];

export default function SportSessionEdit() {
  const { id, fixture: fixtureId } = useLocalSearchParams<{ id?: string; fixture?: string }>();
  const { today } = useNow();
  const sports = useSports((s) => s.sports);
  const existing = useSports((s) => s.sessions.find((x) => x.id === id));
  const fixture = useSports((s) => s.fixtures.find((f) => f.id === fixtureId));
  const { addSession, updateSession, deleteSession } = useSports.getState();
  const [sportId, setSportId] = useState<string | null>(existing?.sportId ?? fixture?.sportId ?? sports.find((s) => !s.archived)?.id ?? null);
  const [kind, setKind] = useState<SportSessionKind>(existing?.kind ?? (fixture ? 'match' : 'training'));
  const [date, setDate] = useState(existing?.date ?? fixture?.date ?? today);
  const [minutes, setMinutes] = useState(existing?.minutes ?? 60);
  const [rpe, setRpe] = useState<number | null>(existing?.rpe ?? null);
  const [opponent, setOpponent] = useState(existing?.opponent ?? fixture?.opponent ?? '');
  const [scoreFor, setScoreFor] = useState<number | null>(existing?.scoreFor ?? null);
  const [scoreAgainst, setScoreAgainst] = useState<number | null>(existing?.scoreAgainst ?? null);
  const [result, setResult] = useState<MatchResult | null>(existing?.result ?? null);
  const [stats, setStats] = useState(existing?.stats ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const inferred = inferResult(scoreFor, scoreAgainst);
  const effectiveResult = inferred ?? result;

  return (
    <FormScreen title={existing ? 'Edit session' : 'Log a session'} saveLabel="Save" fallback="/sports"
      onSave={() => {
        const err = validateSession({ minutes, rpe });
        if (err) return err;
        if (date > today) return 'You can’t log a future session — add it as a fixture instead.';
        const isMatch = kind === 'match';
        const input = {
          sportId, kind, date, minutes, rpe: rpe!,
          opponent: isMatch ? opponent.trim() || undefined : undefined,
          scoreFor: isMatch ? scoreFor : null, scoreAgainst: isMatch ? scoreAgainst : null,
          result: isMatch ? effectiveResult : null,
          stats: stats.trim() || undefined, notes: notes.trim() || undefined,
        };
        if (existing) updateSession(existing.id, input);
        else addSession(input);
      }}
      onDelete={existing ? () => deleteSession(existing.id) : undefined} deleteTitle="Delete this session?">
      <SectionHeader title="Sport" />
      {sports.length ? (
        <ChipRow>{sports.filter((s) => !s.archived || s.id === sportId).map((s) => <Chip key={s.id} label={s.name} color={s.color} selected={sportId === s.id} onPress={() => setSportId(s.id)} />)}</ChipRow>
      ) : <AppText variant="caption" tone="secondary" onPress={() => router.push('/sports/sport-edit')}>No sports yet — <AppText variant="caption" tone="accent">add one</AppText>.</AppText>}
      <SectionHeader title="Type" />
      <ChipRow>{SESSION_KINDS.map((k) => <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />)}</ChipRow>
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      <Stepper label="Duration" value={minutes} onChange={setMinutes} min={5} max={600} step={5} format={formatDuration} />
      <RatingPicker label="How hard was it? (RPE)" value={rpe} onChange={setRpe} max={10} lowLabel="Very easy" highLabel="Maximal" color={FEATURE_MAP.sports.color} />
      {rpe ? <AppText variant="caption" tone="secondary">{RPE_HINT[rpe]} · load {sessionLoad({ minutes, rpe })} AU</AppText> : null}
      {kind === 'match' ? (
        <Card style={{ gap: 12 }}>
          <TextField label="Opponent" value={opponent} onChangeText={setOpponent} maxLength={50} />
          <NumberField label="Your score" value={scoreFor} onChange={setScoreFor} decimals={0} />
          <NumberField label="Their score" value={scoreAgainst} onChange={setScoreAgainst} decimals={0} />
          {inferred ? <AppText variant="caption" tone="secondary">Result: {inferred === 'win' ? 'Win' : inferred === 'loss' ? 'Loss' : 'Draw'}</AppText> : (
            <SegmentedControl<MatchResult | 'none'> options={[{ value: 'none', label: 'No result' }, { value: 'win', label: 'Win' }, { value: 'draw', label: 'Draw' }, { value: 'loss', label: 'Loss' }]} value={result ?? 'none'} onChange={(v) => setResult(v === 'none' ? null : v)} />
          )}
        </Card>
      ) : null}
      <TextField label="Your stats (optional)" value={stats} onChangeText={setStats} placeholder="e.g. 14 points, 6 rebounds" maxLength={120} />
      <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline placeholder="What went well? What to work on?" />
    </FormScreen>
  );
}
