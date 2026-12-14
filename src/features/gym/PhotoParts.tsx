import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { AppText } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort } from '@/utilities/dates';
import { photoSource } from './photoStorage';
import { POSES, type ProgressPhoto } from './photos';

export const poseLabel = (p: ProgressPhoto['pose']) => POSES.find((x) => x.value === p)?.label ?? 'Other';

/** A photo scaled to a width, keeping its shape. */
/** `uri` is a displayable address: use photoSource(photo.file) for saved photos. */
export function PhotoImage({ photo, width, maxHeight, label }: { photo: { uri: string; width: number; height: number }; width: number; maxHeight?: number; label: string }) {
  const { colors, radius } = useTheme();
  const ratio = photo.width && photo.height ? photo.height / photo.width : 4 / 3;
  const h = Math.min(maxHeight ?? Infinity, Math.round(width * ratio));
  return (
    <Image source={{ uri: photo.uri }} accessibilityLabel={label} resizeMode="cover"
      style={{ width, height: h, borderRadius: radius.md, backgroundColor: colors.surface }} />
  );
}

export function PhotoTile({ photo, size, onPress, selected }: { photo: ProgressPhoto; size: number; onPress: () => void; selected?: boolean }) {
  const { colors, radius } = useTheme();
  const label = `${poseLabel(photo.pose)} photo, ${formatDayShort(photo.date)}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} style={{ width: size, gap: 4 }}>
      <View style={{ borderRadius: radius.md, borderWidth: 2, borderColor: selected ? colors.accent : 'transparent' }}>
        <Image source={{ uri: photoSource(photo.file) }} resizeMode="cover" style={{ width: size - 4, height: Math.round((size - 4) * 4 / 3), borderRadius: radius.md - 2, backgroundColor: colors.surface }} />
      </View>
      <AppText variant="caption" tone="secondary" numberOfLines={1}>{formatDayShort(photo.date)} · {poseLabel(photo.pose)}</AppText>
    </Pressable>
  );
}
