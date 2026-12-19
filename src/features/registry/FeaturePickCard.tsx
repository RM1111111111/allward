import React from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { withAlpha } from '@/theme/color';
import type { FeatureDefinition } from './features';

/** Selectable feature card used in onboarding and feature management. */
export function FeaturePickCard({ feature, selected, onToggle }: { feature: FeatureDefinition; selected: boolean; onToggle: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${feature.name}. ${feature.tagline}${feature.status === 'planned' ? '. In development' : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.surfacePressed : colors.surface,
        borderWidth: 1,
        // A soft accent outline marks what's on; the tick carries the clear signal.
        borderColor: selected ? withAlpha(colors.accent, 0.35) : colors.border,
      })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised }}>
        <Icon name={feature.icon} size={20} color={feature.color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="bodyStrong">{feature.name}</AppText>
          {feature.status === 'planned' ? (
            <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: colors.surfaceRaised }}>
              <AppText variant="caption" tone="tertiary" style={{ fontSize: 10 }}>IN DEVELOPMENT</AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" tone="secondary">{feature.tagline}</AppText>
      </View>
      <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.accent : 'transparent', borderWidth: selected ? 0 : 1.5, borderColor: colors.textTertiary }}>
        {selected ? <Icon name="check" size={15} color={colors.onAccent} strokeWidth={2.6} /> : null}
      </View>
    </Pressable>
  );
}
