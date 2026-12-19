/** Numeric inputs, ratings, steppers, badges and progress rows used by feature screens. */
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, readableOn } from '@/theme/color';
import { formatNumber, parseNumber } from '@/utilities/format';
import { AppText } from './AppText';
import { Card } from './Card';
import { IconButton } from './IconButton';
import { ProgressBar } from './Progress';
import { TextField } from './TextField';

/** Number input that keeps the user's text while typing and reports a parsed number (or null). */
export function NumberField({
  label, value, onChange, placeholder, hint, prefix, suffix, decimals = 2, allowNegative = false, min, max,
}: {
  label: string; value: number | null; onChange: (n: number | null) => void; placeholder?: string; hint?: string;
  prefix?: string; suffix?: string; decimals?: number; allowNegative?: boolean; min?: number; max?: number;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const [err, setErr] = useState<string | null>(null);
  // Keep in sync when the value is changed from outside (e.g. a quick-pick button).
  useEffect(() => {
    const parsed = parseNumber(text);
    if (value !== parsed) setText(value === null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <View>
      <TextField
        label={label}
        value={text}
        placeholder={placeholder ?? (prefix ? `${prefix}0` : '0')}
        keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
        hint={!err ? [hint, suffix ? `In ${suffix}` : null].filter(Boolean).join(' · ') || undefined : undefined}
        error={err}
        onChangeText={(t) => {
          setText(t);
          if (!t.trim()) { setErr(null); onChange(null); return; }
          let n = parseNumber(t);
          if (n === null) { setErr('Enter a number'); onChange(null); return; }
          if (!allowNegative && n < 0) { setErr('Must be zero or more'); onChange(null); return; }
          if (min !== undefined && n < min) { setErr(`Minimum ${formatNumber(min, decimals)}`); onChange(null); return; }
          if (max !== undefined && n > max) { setErr(`Maximum ${formatNumber(max, decimals)}`); onChange(null); return; }
          n = Math.round(n * 10 ** decimals) / 10 ** decimals;
          setErr(null);
          onChange(n);
        }}
      />
    </View>
  );
}

/** 1–5 (or custom length) rating as a row of numbered circles. Tapping the selected value clears it if `allowClear`. */
export function RatingPicker({
  label, value, onChange, max = 5, lowLabel, highLabel, color, allowClear = true,
}: {
  label: string; value: number | null; onChange: (n: number | null) => void; max?: number; lowLabel?: string; highLabel?: string; color?: string; allowClear?: boolean;
}) {
  const { colors, spacing } = useTheme();
  const c = color ?? colors.accent;
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <AppText variant="label" tone="secondary">{label}</AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => {
          const on = value === n;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${label} ${n} of ${max}`}
              onPress={() => onChange(on && allowClear ? null : n)}
              style={{ flex: 1, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c : colors.surface, borderWidth: 1, borderColor: on ? c : colors.border }}
            >
              <AppText variant="bodyStrong" color={on ? readableOn(c) : colors.textSecondary}>{n}</AppText>
            </Pressable>
          );
        })}
      </View>
      {lowLabel || highLabel ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone="tertiary">{lowLabel}</AppText>
          <AppText variant="caption" tone="tertiary">{highLabel}</AppText>
        </View>
      ) : null}
    </View>
  );
}

export function Stepper({ label, value, onChange, min = 0, max = 999, step = 1, format }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; format?: (n: number) => string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="bodyStrong" style={{ flex: 1 }}>{label}</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconButton icon="minus" label={`Decrease ${label}`} variant="filled" size={38} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
        <AppText variant="heading" style={{ minWidth: 54, textAlign: 'center' }} accessibilityLiveRegion="polite">{format ? format(value) : value}</AppText>
        <IconButton icon="plus" label={`Increase ${label}`} variant="filled" size={38} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
      </View>
    </View>
  );
}

export function Badge({ label, color, tone = 'soft' }: { label: string; color?: string; tone?: 'soft' | 'solid' }) {
  const { colors } = useTheme();
  const c = color ?? colors.accent;
  const solid = tone === 'solid';
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: solid ? c : colors.surfaceRaised, borderWidth: solid ? 0 : 1, borderColor: colors.border }}>
      <AppText variant="caption" color={solid ? readableOn(c) : ensureContrast(c, colors.surfaceRaised, 4.5)} style={{ fontSize: 11, fontFamily: 'Inter_500Medium' }}>{label}</AppText>
    </View>
  );
}

/** Label + value + bar, e.g. a budget or a macro. `ratio` > 1 shows as over. */
export function ProgressRow({ label, detail, ratio, color, overColor }: { label: string; detail?: string; ratio: number; color?: string; overColor?: string }) {
  const { colors, spacing } = useTheme();
  const over = ratio > 1;
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>{label}</AppText>
        {detail ? <AppText variant="caption" tone={over ? 'danger' : 'secondary'}>{detail}</AppText> : null}
      </View>
      <ProgressBar value={Math.min(1, ratio)} color={over ? overColor ?? colors.danger : color} label={label} />
    </View>
  );
}

/** A card with 2–4 statistics side by side. */
export function StatsCard({ items }: { items: { value: string; label: string; unit?: string }[] }) {
  const { typography, spacing } = useTheme();
  // Shrink every value in the card together when the longest one would not fit (web can't auto-fit text).
  const longest = Math.max(...items.map((i) => i.value.length + (i.unit ? i.unit.length : 0)));
  const per = items.length >= 3 ? 6 : 10;
  const size = longest <= per ? 26 : Math.max(16, Math.floor(26 * (per / longest) + 2));
  return (
    <Card style={{ flexDirection: 'row', gap: spacing.md }}>
      {items.map((it) => (
        <View key={it.label} style={{ flex: 1 }} accessible accessibilityLabel={`${it.label}: ${it.value}${it.unit ? ' ' + it.unit : ''}`}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
            <AppText style={{ ...typography.stat, fontSize: size, lineHeight: size + 4, letterSpacing: -0.6 }} numberOfLines={1} adjustsFontSizeToFit>{it.value}</AppText>
            {it.unit ? <AppText variant="caption" tone="secondary" style={{ marginBottom: 3 }}>{it.unit}</AppText> : null}
          </View>
          <AppText variant="caption" tone="secondary" numberOfLines={2}>{it.label}</AppText>
        </View>
      ))}
    </Card>
  );
}
