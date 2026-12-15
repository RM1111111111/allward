/** Front and back body diagram that highlights the muscles an exercise works. Drawn for ALLWARD. */
import React, { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { AppText } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { mix } from '@/theme/color';
import { MUSCLE_NAMES, type Muscle } from './guides';
import { detailPaths, figurePaths, FIGURE_HALF_WIDTH, FIGURE_HEIGHT, type View as BodyView } from './bodyShapes';

const GAP = 16;
const VIEW_W = FIGURE_HALF_WIDTH * 4 + GAP + 4;
const VIEW_H = FIGURE_HEIGHT + 2;
const CENTRES: Record<BodyView, number> = { front: FIGURE_HALF_WIDTH + 2, back: FIGURE_HALF_WIDTH * 3 + GAP + 2 };

type Level = -1 | 0 | 1 | 2; // -1 neutral body part, 0 not worked, 1 also worked, 2 main

/** Colour for muscles that are "also worked" (shared with the legend swatch). */
export function alsoWorkedColor(surface: string, color: string, scheme: 'dark' | 'light'): string {
  return mix(surface, color, scheme === 'dark' ? 0.38 : 0.5);
}

export function MuscleMap({ primary, secondary, color, width = 280 }: { primary: Muscle[]; secondary: Muscle[]; color: string; width?: number }) {
  const { colors, scheme, spacing } = useTheme();
  const gradientId = `mm${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const level = (ms: Muscle[]): Level => (!ms.length ? -1 : ms.some((m) => primary.includes(m)) ? 2 : ms.some((m) => secondary.includes(m)) ? 1 : 0);

  const gapColor = colors.surface;
  const idle = colors.track;
  const neutral = mix(colors.surface, colors.track, 0.55);
  const also = alsoWorkedColor(colors.surface, color, scheme);
  const dark = scheme === 'dark';
  const fillFor = (l: Level) => (l === 2 ? `url(#${gradientId})` : l === 1 ? also : l === 0 ? idle : neutral);

  const height = Math.round((width * VIEW_H) / VIEW_W);
  const label = `Muscles worked. Main: ${primary.map((m) => MUSCLE_NAMES[m]).join(', ')}${secondary.length ? `. Also: ${secondary.map((m) => MUSCLE_NAMES[m]).join(', ')}` : ''}.`;

  const figure = (view: BodyView) => {
    const paths = figurePaths(view, CENTRES[view]).map((p) => ({ ...p, level: level(p.muscles) }));
    return (
      <G key={view}>
        {/* Soft glow behind the main muscles */}
        {paths.filter((p) => p.level === 2).map((p, i) => (
          <Path key={`g${i}`} d={p.d} fill={color} fillOpacity={dark ? 0.25 : 0.18} stroke={color} strokeOpacity={dark ? 0.16 : 0.12} strokeWidth={3.2} strokeLinejoin="round" />
        ))}
        {paths.map((p, i) => (
          <Path key={`m${i}`} d={p.d} fill={fillFor(p.level)} stroke={gapColor} strokeWidth={1.1} strokeLinejoin="round" />
        ))}
        {detailPaths(view, CENTRES[view]).map((d, i) => (
          <Path key={`d${i}`} d={d} fill="none" stroke={gapColor} strokeOpacity={0.55} strokeWidth={0.8} strokeLinecap="round" />
        ))}
      </G>
    );
  };

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ alignItems: 'center', gap: spacing.sm }}>
      <Svg width={width} height={height} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={dark ? mix(color, '#FFFFFF', 0.35) : color} />
            <Stop offset="1" stopColor={dark ? color : mix(color, '#000000', 0.14)} />
          </LinearGradient>
        </Defs>
        {figure('front')}
        {figure('back')}
      </Svg>
      <View style={{ flexDirection: 'row', width }}>
        <AppText variant="label" tone="tertiary" align="center" style={{ flex: 1 }}>Front</AppText>
        <AppText variant="label" tone="tertiary" align="center" style={{ flex: 1 }}>Back</AppText>
      </View>
    </View>
  );
}
