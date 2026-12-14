import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, BarChart, Button, Card, EmptyState, IconButton, NumberField, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { useRecovery } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { painTrend } from '@/features/recovery/logic';
import { diffDays, formatDayShort } from '@/utilities/dates';
import { FEATURE_MAP } from '@/features/registry/features';

export default function InjuryDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const injury = useRecovery((s) => s.injuries.find((i) => i.id === id));
  const { addInjuryNote, deleteInjuryNote } = useRecovery.getState();
  const [text, setText] = useState('');
  const [pain, setPain] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!injury) return <Screen header={<ScreenHeader title="Injury" />}><EmptyState icon="bandage" title="Injury not found" /></Screen>;
  const trend = painTrend(injury).slice(-10);
  const days = Math.abs(diffDays(injury.startDate, injury.resolvedDate ?? today));

  return (
    <Screen header={<ScreenHeader title={injury.name} subtitle={`${injury.area} · ${injury.status === 'resolved' ? 'Resolved' : `day ${days + 1}`}`} right={<IconButton icon="edit" label="Edit injury" onPress={() => router.push(`/recovery/injury-edit?id=${injury.id}`)} />} />}>
      {injury.professionalAdvice ? <Card style={{ gap: 4 }}><AppText variant="label" tone="secondary">Professional advice</AppText><AppText>{injury.professionalAdvice}</AppText></Card> : null}
      {injury.rehabExercises.length ? (
        <Card style={{ gap: 6 }}>
          <AppText variant="label" tone="secondary">Rehab exercises</AppText>
          {injury.rehabExercises.map((r, i) => <AppText key={i}>• {r}</AppText>)}
        </Card>
      ) : null}
      {trend.length > 1 ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="label" tone="secondary">Pain (0–10) over time</AppText>
          <BarChart color={FEATURE_MAP.recovery.color} data={trend.map((t, i) => ({ label: formatDayShort(t.date).split(' ')[0], value: t.pain / 10, highlight: i === trend.length - 1 }))} />
        </Card>
      ) : null}
      <SectionHeader title="Add an update" />
      <NumberField label="Pain today (0–10, optional)" value={pain} onChange={setPain} decimals={0} min={0} max={10} />
      <TextField label="How is it?" value={text} onChangeText={setText} multiline placeholder="e.g. Walked without limping today" />
      {err ? <AppText variant="caption" tone="danger">{err}</AppText> : null}
      <Button label="Save update" size="md" variant="secondary" onPress={() => {
        if (!text.trim() && pain === null) { setErr('Write a note or enter a pain level.'); return; }
        addInjuryNote(injury.id, { date: today, pain, text: text.trim() });
        setText(''); setPain(null); setErr(null);
      }} />
      {injury.notes.length ? (
        <>
          <SectionHeader title="History" />
          {[...injury.notes].reverse().map((n) => (
            <Card key={n.id} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" tone="secondary">{formatDayShort(n.date)}{n.pain !== null ? ` · pain ${n.pain}/10` : ''}</AppText>
                {n.text ? <AppText>{n.text}</AppText> : null}
              </View>
              <IconButton icon="trash" label="Delete update" size={32} onPress={() => deleteInjuryNote(injury.id, n.id)} />
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
