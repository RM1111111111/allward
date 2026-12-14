import React, { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { AppText, Card, EmptyState, Screen, ScreenHeader, SectionHeader } from '@/components';
import { useGym, usePhotos } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { comparison, defaultPair, sortPhotos } from '@/features/gym/photos';
import { photoSource } from '@/features/gym/photoStorage';
import { PhotoImage, PhotoTile, poseLabel } from '@/features/gym/PhotoParts';
import { toDisplayWeight } from '@/features/gym/logic';
import { formatDayShort } from '@/utilities/dates';

export default function ComparePhotos() {
  const { spacing } = useTheme();
  const { width } = useWindowDimensions();
  const photos = usePhotos((s) => s.photos);
  const unit = useGym((s) => s.unit);
  const pair = defaultPair(photos);
  const [beforeId, setBeforeId] = useState(pair?.[0].id ?? null);
  const [afterId, setAfterId] = useState(pair?.[1].id ?? null);
  const before = photos.find((p) => p.id === beforeId);
  const after = photos.find((p) => p.id === afterId);
  if (photos.length < 2) return <Screen header={<ScreenHeader title="Compare" />}><EmptyState icon="compare" title="Add at least two photos" message="Then you can see them side by side." /></Screen>;
  const half = Math.floor((Math.min(width, 520) - spacing.xl * 2 - spacing.sm) / 2);
  const list = sortPhotos(photos).reverse();
  const c = before && after ? comparison(before, after) : null;
  const strip = (selected: string | null, onPick: (id: string) => void, label: string) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} contentContainerStyle={{ gap: spacing.sm }}>
      {list.map((p) => <PhotoTile key={p.id} photo={p} size={76} selected={p.id === selected} onPress={() => onPick(p.id)} />)}
    </ScrollView>
  );
  return (
    <Screen header={<ScreenHeader title="Compare" />}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {[before, after].map((p, i) => (
          <View key={i} style={{ width: half, gap: 4 }}>
            <AppText variant="label" tone="secondary">{i === 0 ? 'Before' : 'After'}</AppText>
            {p ? <PhotoImage photo={{ uri: photoSource(p.file), width: 3, height: 4 }} width={half} label={`${i === 0 ? 'Before' : 'After'}: ${poseLabel(p.pose)}, ${formatDayShort(p.date)}`} /> : null}
            {p ? <AppText variant="caption" tone="secondary">{formatDayShort(p.date)} · {poseLabel(p.pose)}</AppText> : null}
          </View>
        ))}
      </View>
      {c ? (
        <Card style={{ gap: 4 }}>
          <AppText variant="bodyStrong">{c.days} day{c.days === 1 ? '' : 's'} apart</AppText>
          {c.weightChange !== null ? <AppText tone="secondary">Body weight {c.weightChange === 0 ? 'unchanged' : `${c.weightChange > 0 ? '+' : '−'}${Math.round(Math.abs(toDisplayWeight(c.weightChange, unit)) * 10) / 10} ${unit}`}</AppText> : <AppText variant="caption" tone="tertiary">Add body weight to both photos to see the change.</AppText>}
        </Card>
      ) : null}
      <SectionHeader title="Before" />
      {strip(beforeId, setBeforeId, 'Choose the before photo')}
      <SectionHeader title="After" />
      {strip(afterId, setAfterId, 'Choose the after photo')}
    </Screen>
  );
}
