/** Progress indicators and charts. Subtle tracks, rounded caps, no gridline clutter. */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

export function ProgressRing({ value, size = 88, stroke = 8, color, children, label }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode; label?: string }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(1, value || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
        {v > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color ?? colors.accent}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - v)}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

export function ProgressBar({ value, color, height = 6, label }: { value: number; color?: string; height?: number; label?: string }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={{ height, borderRadius: height, backgroundColor: colors.track, overflow: 'hidden' }}
    >
      <View style={{ width: `${v * 100}%`, height, borderRadius: height, backgroundColor: color ?? colors.accent }} />
    </View>
  );
}

/** Large statistic with a label. */
export function Stat({ value, label, unit, size = 'md' }: { value: string | number; label: string; unit?: string; size?: 'md' | 'lg' }) {
  const { typography } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label}: ${value}${unit ? ' ' + unit : ''}`}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
        <AppText style={size === 'lg' ? typography.stat : { ...typography.stat, fontSize: 30, lineHeight: 34, letterSpacing: -0.8 }}>{value}</AppText>
        {unit ? <AppText tone="secondary" style={{ marginBottom: size === 'lg' ? 8 : 4 }}>{unit}</AppText> : null}
      </View>
      <AppText variant="caption" tone="secondary">{label}</AppText>
    </View>
  );
}

/** Minimal vertical bar chart (e.g. last 7 days). Values 0–1. */
export function BarChart({ data, height = 72, color }: { data: { label: string; value: number; highlight?: boolean }[]; height?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${d.label}: ${Math.round(d.value * 100)}%`}>
          <View style={{ width: '100%', height, justifyContent: 'flex-end', borderRadius: 6, backgroundColor: colors.track, overflow: 'hidden' }}>
            <View style={{ height: Math.max(0, Math.min(1, d.value)) * height, backgroundColor: d.highlight ? color ?? colors.accent : colors.textTertiary, borderRadius: 6 }} />
          </View>
          <AppText variant="caption" tone={d.highlight ? 'primary' : 'tertiary'} style={{ fontSize: 11 }}>{d.label}</AppText>
        </View>
      ))}
    </View>
  );
}

/** GitHub-style consistency heatmap; cells are columns of 7 days (Mon→Sun). */
export function Heatmap({ cells, color, cell = 13 }: { cells: { date: string; status?: 'done' | 'rest'; scheduled: boolean; future: boolean }[]; color?: string; cell?: number }) {
  const { colors } = useTheme();
  const c = color ?? colors.accent;
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel="Completion heatmap">
      {weeks.map((w, wi) => (
        <View key={wi} style={{ gap: 4 }}>
          {w.map((d) => (
            <View
              key={d.date}
              style={{
                width: cell,
                height: cell,
                borderRadius: 4,
                backgroundColor: d.future ? 'transparent' : d.status === 'done' ? c : d.status === 'rest' ? colors.textTertiary : d.scheduled ? colors.track : 'transparent',
                borderWidth: d.future || (!d.scheduled && !d.status) ? 1 : 0,
                borderColor: colors.track,
                opacity: d.status === 'rest' ? 0.5 : 1,
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
