import React, { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, ChipRow, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, TextField, TimeField } from '@/components';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDuration, formatTime } from '@/utilities/dates';

export default function ScheduleSettings() {
  const { spacing } = useTheme();
  const s = usePreferences((st) => st.schedule);
  const set = usePreferences((st) => st.setSchedule);
  const [mealLabel, setMealLabel] = useState('');
  const [mealStart, setMealStart] = useState<number | null>(18 * 60 + 30);
  const [mealEnd, setMealEnd] = useState<number | null>(19 * 60);
  const [err, setErr] = useState<string | null>(null);
  const sleepHours = ((s.wake - s.sleepStart + 1440) % 1440) / 60;

  const addMeal = () => {
    if (!mealLabel.trim()) return setErr('Name the meal, e.g. Dinner.');
    if (mealStart === null || mealEnd === null || mealEnd <= mealStart) return setErr('Meal end must be after its start.');
    set({ meals: [...s.meals, { label: mealLabel.trim(), start: mealStart, end: mealEnd }].sort((a, b) => a.start - b.start) });
    setMealLabel('');
    setErr(null);
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Availability" subtitle="How ALLWARD works out your real free time." />}>
      <SectionHeader title="Sleep window" />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><TimeField label="Bedtime" value={s.sleepStart} onChange={(v) => v !== null && set({ sleepStart: v % 1440 })} /></View>
        <View style={{ flex: 1 }}><TimeField label="Wake up" value={s.wake} onChange={(v) => v !== null && set({ wake: v % 1440 })} /></View>
      </View>
      <AppText variant="caption" tone={sleepHours < 8 ? 'danger' : 'tertiary'}>
        {sleepHours.toFixed(1)} hours of sleep protected.{sleepHours < 8 ? ' Most students and athletes need 8–10 hours.' : ''}
      </AppText>
      <SectionHeader title="Smallest useful gap" />
      <ChipRow>{[15, 30, 45, 60].map((m) => <Chip key={m} label={`${m} min`} selected={s.minSlotMin === m} onPress={() => set({ minSlotMin: m })} />)}</ChipRow>
      <SectionHeader title="Protected personal time each day" />
      <ChipRow>{[0, 30, 60, 90, 120].map((m) => <Chip key={m} label={m ? formatDuration(m) : 'None'} selected={s.protectedFreeMin === m} onPress={() => set({ protectedFreeMin: m })} />)}</ChipRow>
      <AppText variant="caption" tone="tertiary">Smart scheduling will always leave at least this much free time untouched.</AppText>
      <SectionHeader title="Meal times" />
      {s.meals.length ? (
        <ListGroup>
          {s.meals.map((m, i) => (
            <ListRow key={i} title={m.label} subtitle={`${formatTime(m.start)}–${formatTime(m.end)}`} chevron={false}
              right={<IconButton icon="trash" label={`Remove ${m.label}`} size={34} onPress={() => set({ meals: s.meals.filter((_, j) => j !== i) })} />} />
          ))}
        </ListGroup>
      ) : <AppText variant="caption" tone="tertiary">No meal times set.</AppText>}
      <TextField label="Meal" value={mealLabel} onChangeText={setMealLabel} placeholder="e.g. Dinner" error={err} />
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}><TimeField label="From" value={mealStart} onChange={setMealStart} /></View>
        <View style={{ flex: 1 }}><TimeField label="To" value={mealEnd} onChange={setMealEnd} /></View>
      </View>
      <Button label="Add meal time" variant="secondary" icon="plus" onPress={addMeal} />
    </Screen>
  );
}
