import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, ColorSwatches, ProgressBar, ProgressRing, SectionHeader, SegmentedControl, TextField } from '@/components';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { ACCENT_PRESETS } from '@/theme/tokens';
import { normalizeHex } from '@/theme/color';

/** Shared by onboarding and Settings → Appearance. Changes apply live. */
export function AppearanceEditor() {
  const { colors, spacing } = useTheme();
  const mode = usePreferences((s) => s.appearance.mode);
  const accent = usePreferences((s) => s.appearance.accent);
  const setMode = usePreferences((s) => s.setAppearanceMode);
  const setAccent = usePreferences((s) => s.setAccent);
  const [hex, setHex] = useState(accent);
  const [hexError, setHexError] = useState<string | null>(null);
  // Keep the text field in sync when the accent changes elsewhere (e.g. Reset).
  useEffect(() => {
    if (normalizeHex(hex) !== accent) { setHex(accent); setHexError(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accent]);

  return (
    <View style={{ gap: spacing.lg }}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <ProgressRing value={0.72} size={76} stroke={7} label="Preview progress ring">
            <AppText variant="bodyStrong">72%</AppText>
          </ProgressRing>
          <View style={{ flex: 1, gap: spacing.sm }}>
            <AppText variant="bodyStrong">Live preview</AppText>
            <ProgressBar value={0.45} label="Preview bar" />
            <AppText variant="caption" tone="accent">Accent text stays readable</AppText>
          </View>
        </View>
        <View style={{ marginTop: spacing.lg }}>
          <Button label="Primary button" onPress={() => {}} size="md" />
        </View>
      </Card>

      <SectionHeader title="Appearance" />
      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[{ value: 'dark', label: 'Dark', icon: 'moon' }, { value: 'light', label: 'Light', icon: 'sun' }, { value: 'system', label: 'System', icon: 'monitor' }]}
      />

      <SectionHeader title="Accent colour" />
      <ColorSwatches colors={ACCENT_PRESETS.map((p) => p.hex)} value={accent} onChange={(c) => { setAccent(c); setHex(c); setHexError(null); }} />
      <TextField
        label="Custom hex"
        value={hex}
        autoCapitalize="characters"
        maxLength={7}
        placeholder="#39F58B"
        error={hexError}
        onChangeText={(t) => {
          setHex(t);
          const n = normalizeHex(t);
          if (n && (t.replace('#', '').length === 6)) { setAccent(n); setHexError(null); }
          else setHexError(t.replace('#', '').length >= 6 ? 'Use a 6-digit hex colour like #4DA3FF' : null);
        }}
      />
      {colors.accent.toUpperCase() !== accent.toUpperCase() ? (
        <AppText variant="caption" tone="tertiary">Adjusted slightly to {colors.accent} so text on it stays readable.</AppText>
      ) : null}
    </View>
  );
}
