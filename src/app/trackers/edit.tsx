import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Chip, ChipRow, ColorSwatches, FormScreen, ListGroup, ListRow, NumberField, SectionHeader, SegmentedControl, TextField, Toggle } from '@/components';
import { useFinances, useTrackers } from '@/state';
import { TRACKER_COLORS } from '@/theme/tokens';
import { TRACKER_TYPES, type Aggregate, type TrackerGoal, type TrackerType } from '@/features/trackers/types';
import { currencySymbol } from '@/utilities/format';

export default function TrackerEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useTrackers((s) => s.trackers.find((t) => t.id === id));
  const hasEntries = useTrackers((s) => s.entries.some((e) => e.trackerId === id));
  const count = useTrackers((s) => s.trackers.length);
  const currency = useFinances((s) => s.currency);
  const { addTracker, updateTracker, deleteTracker } = useTrackers.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<TrackerType>(existing?.type ?? 'number');
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [aggregate, setAggregate] = useState<Aggregate>(existing?.aggregate ?? 'sum');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[count % TRACKER_COLORS.length]);
  const [hasGoal, setHasGoal] = useState(!!existing?.goal);
  const [direction, setDirection] = useState<TrackerGoal['direction']>(existing?.goal?.direction ?? 'atLeast');
  const [period, setPeriod] = useState<TrackerGoal['period']>(existing?.goal?.period ?? 'day');
  const g = existing?.goal;
  const [target, setTarget] = useState<number | null>(g ? (existing!.type === 'money' ? g.target / 100 : g.target) : null);
  const [archived, setArchived] = useState(existing?.archived ?? false);
  const numeric = type === 'number' || type === 'duration' || type === 'money';
  const goalAllowed = type !== 'text';
  const targetLabel = type === 'duration' ? 'Target (minutes)' : type === 'checkbox' ? 'Target (days)' : type === 'rating' ? 'Target rating (1–5)' : 'Target';

  return (
    <FormScreen title={existing ? 'Edit tracker' : 'New tracker'} saveLabel="Save" fallback="/trackers"
      onSave={() => {
        if (!name.trim()) return 'Give your tracker a name.';
        let goal: TrackerGoal | null = null;
        if (hasGoal && goalAllowed) {
          if (target === null || target <= 0) return 'Enter a goal target above zero, or turn the goal off.';
          if (type === 'rating' && target > 5) return 'A rating goal must be between 1 and 5.';
          if (type === 'checkbox' && period === 'day') return 'For yes/no trackers, set a weekly goal (days per week).';
          if (type === 'checkbox' && target > 7) return 'A week has 7 days.';
          goal = { target: type === 'money' ? Math.round(target * 100) : target, period: type === 'rating' ? 'day' : period, direction };
        }
        const input = { name, type, unit: type === 'number' ? unit : undefined, aggregate: numeric ? aggregate : 'sum' as Aggregate, color, goal, archived };
        if (existing) updateTracker(existing.id, input);
        else addTracker(input);
      }}
      onDelete={existing ? () => deleteTracker(existing.id) : undefined} deleteTitle="Delete this tracker?" deleteMessage="All of its entries are deleted too. Archive it instead to keep the history.">
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Pages read" maxLength={40} autoFocus={!existing} />
      <SectionHeader title="What are you tracking?" />
      {hasEntries ? (
        <AppText variant="caption" tone="secondary">Type: {TRACKER_TYPES.find((x) => x.value === type)?.label}. The type can’t change once you have entries.</AppText>
      ) : (
        <>
          <ChipRow>
            {TRACKER_TYPES.map((x) => <Chip key={x.value} label={x.label} selected={type === x.value} onPress={() => { setType(x.value); if (x.value === 'checkbox') setPeriod('week'); }} />)}
          </ChipRow>
          <AppText variant="caption" tone="tertiary">{TRACKER_TYPES.find((x) => x.value === type)?.hint}</AppText>
        </>
      )}
      {type === 'number' ? <TextField label="Unit (optional)" value={unit} onChangeText={setUnit} placeholder="e.g. pages, km, glasses" maxLength={16} /> : null}
      {numeric ? (
        <View style={{ gap: 8 }}>
          <AppText variant="label" tone="secondary">If you log more than once a day</AppText>
          <SegmentedControl value={aggregate} onChange={setAggregate} options={[{ value: 'sum', label: 'Add up' }, { value: 'average', label: 'Average' }, { value: 'last', label: 'Latest' }]} />
        </View>
      ) : null}
      {goalAllowed ? (
        <>
          <ListGroup><ListRow title="Set a goal" subtitle="Get progress and streaks against a target" right={<Toggle value={hasGoal} onChange={setHasGoal} label="Set a goal" />} /></ListGroup>
          {hasGoal ? (
            <View style={{ gap: 12 }}>
              {type !== 'rating' && type !== 'checkbox' ? (
                <SegmentedControl value={direction} onChange={setDirection} options={[{ value: 'atLeast', label: 'At least' }, { value: 'atMost', label: 'At most' }]} />
              ) : null}
              <NumberField label={targetLabel} value={target} onChange={setTarget} prefix={type === 'money' ? currencySymbol(currency) : undefined} decimals={type === 'money' || type === 'number' ? 2 : 0} suffix={type === 'number' && unit ? unit : undefined} />
              {type !== 'rating' && type !== 'checkbox' ? (
                <SegmentedControl value={period} onChange={setPeriod} options={[{ value: 'day', label: 'Per day' }, { value: 'week', label: 'Per week' }]} />
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      {existing ? <ListGroup><ListRow title="Archived" subtitle="Hide it but keep its history" right={<Toggle value={archived} onChange={setArchived} label="Archived" />} /></ListGroup> : null}
    </FormScreen>
  );
}
