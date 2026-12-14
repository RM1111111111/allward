import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ConfirmDialog, DateField, EmptyState, IconButton, NumberField, Screen, ScreenHeader, TextField } from '@/components';
import { useGym, usePhotos } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { POSES, type Pose } from '@/features/gym/photos';
import { photoSource } from '@/features/gym/photoStorage';
import { PhotoImage, poseLabel } from '@/features/gym/PhotoParts';
import { fromDisplayWeight, toDisplayWeight } from '@/features/gym/logic';
import { formatDayLong } from '@/utilities/dates';

export default function PhotoDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const { today } = useNow();
  const p = usePhotos((s) => s.photos.find((x) => x.id === id));
  const { updatePhoto, deletePhoto } = usePhotos.getState();
  const unit = useGym((s) => s.unit);
  const [editing, setEditing] = useState(false);
  const [pose, setPose] = useState<Pose>(p?.pose ?? 'front');
  const [date, setDate] = useState<string | null>(p?.date ?? today);
  const [weight, setWeight] = useState<number | null>(p?.weightKg != null ? Math.round(toDisplayWeight(p.weightKg, unit) * 10) / 10 : null);
  const [note, setNote] = useState(p?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!p) return <Screen header={<ScreenHeader title="Photo" />}><EmptyState icon="image" title="Photo not found" message="It may have been deleted." actionLabel="Back to photos" onAction={() => router.replace('/gym/photos')} /></Screen>;
  const w = Math.min(width, 520) - spacing.xl * 2;
  return (
    <Screen header={<ScreenHeader title={formatDayLong(p.date)} right={<IconButton icon="trash" label="Delete photo" onPress={() => setConfirm(true)} />} />}>
      <PhotoImage photo={{ uri: photoSource(p.file), width: p.width, height: p.height }} width={w} maxHeight={560} label={`${poseLabel(p.pose)} progress photo`} />
      {editing ? (
        <View style={{ gap: spacing.md }}>
          <ChipRow>{POSES.map((x) => <Chip key={x.value} label={x.label} selected={pose === x.value} onPress={() => setPose(x.value)} />)}</ChipRow>
          <DateField label="Date" value={date} onChange={setDate} />
          <NumberField label={`Body weight (optional, ${unit})`} value={weight} onChange={setWeight} decimals={1} max={500} />
          <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} />
          {error ? <AppText variant="caption" tone="danger">{error}</AppText> : null}
          <Button label="Save changes" onPress={() => {
            if (!date || date > today) { setError('Choose a date that isn’t in the future.'); return; }
            updatePhoto(p.id, { pose, date, weightKg: weight === null ? null : fromDisplayWeight(weight, unit), note: note.trim() || undefined });
            setEditing(false); setError(null);
          }} />
        </View>
      ) : (
        <View style={{ gap: spacing.xs }}>
          <AppText variant="bodyStrong">{poseLabel(p.pose)}{p.weightKg != null ? ` · ${Math.round(toDisplayWeight(p.weightKg, unit) * 10) / 10} ${unit}` : ''}</AppText>
          {p.note ? <AppText tone="secondary">{p.note}</AppText> : null}
          <Button label="Edit details" icon="edit" variant="secondary" size="md" onPress={() => setEditing(true)} />
        </View>
      )}
      <ConfirmDialog visible={confirm} title="Delete this photo?" message="It’s removed from this device permanently." confirmLabel="Delete" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); deletePhoto(p.id); router.back(); }} />
    </Screen>
  );
}
