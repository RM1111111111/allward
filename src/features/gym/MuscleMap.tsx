/** Front and back body diagram that highlights the muscles an exercise works. Drawn for ALLWARD. */
import React from 'react';
import { View } from 'react-native';
import Svg, { Ellipse, Path, Rect, Circle } from 'react-native-svg';
import { AppText } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { MUSCLE_NAMES, type Muscle } from './guides';

type Level = 0 | 1 | 2;

function Figure({ ox, back, level, on, mid, off, base }: { ox: number; back: boolean; level: (...m: Muscle[]) => Level; on: string; mid: string; off: string; base: string }) {
  const c = ox + 50;
  const fill = (l: Level) => (l === 2 ? on : l === 1 ? mid : off);
  const pair = (render: (s: 1 | -1) => React.ReactNode) => <>{render(-1)}{render(1)}</>;
  return (
    <>
      {/* Neutral parts */}
      <Ellipse cx={c} cy={13} rx={8} ry={10} fill={base} />
      <Rect x={c - 4} y={22} width={8} height={7} rx={2} fill={base} />
      <Path d={`M${c - 13} 77 L${c + 13} 77 L${c + 11} 90 L${c - 11} 90 Z`} fill={base} />
      {pair((s) => <Circle key={`h${s}`} cx={c + s * 28} cy={88} r={3.4} fill={base} />)}
      {pair((s) => <Circle key={`k${s}`} cx={c + s * 8.5} cy={129} r={3.4} fill={base} />)}
      {pair((s) => <Ellipse key={`f${s}`} cx={c + s * 9.5} cy={166} rx={4.6} ry={2.6} fill={base} />)}
      {/* Arms */}
      {pair((s) => <Ellipse key={`fa${s}`} cx={c + s * 27} cy={72} rx={3.8} ry={10} fill={fill(level('forearms'))} />)}
      {pair((s) => <Ellipse key={`ua${s}`} cx={c + s * 24} cy={52} rx={4.6} ry={9.5} fill={fill(back ? level('triceps') : level('biceps'))} />)}
      {pair((s) => <Ellipse key={`d${s}`} cx={c + s * 19.5} cy={35} rx={7.2} ry={7.6} fill={fill(back ? level('rearDelts', 'sideDelts') : level('frontDelts', 'sideDelts'))} />)}
      {back ? (
        <>
          {pair((s) => <Ellipse key={`ub${s}`} cx={c + s * 8} cy={41} rx={5.5} ry={6.5} fill={fill(level('upperBack'))} />)}
          <Path d={`M${c} 22 L${c - 13} 30 L${c - 5} 35 L${c} 47 L${c + 5} 35 L${c + 13} 30 Z`} fill={fill(level('traps'))} />
          {pair((s) => <Path key={`l${s}`} d={`M${c + s * 6} 48 L${c + s * 15} 41 Q${c + s * 17.5} 56 ${c + s * 9} 69 L${c + s * 5.5} 64 Z`} fill={fill(level('lats'))} />)}
          <Rect x={c - 5} y={58} width={10} height={18} rx={3} fill={fill(level('lowerBack'))} />
          {pair((s) => <Ellipse key={`g${s}`} cx={c + s * 6.5} cy={86} rx={7} ry={8} fill={fill(level('glutes'))} />)}
          {pair((s) => <Ellipse key={`hs${s}`} cx={c + s * 8.5} cy={111} rx={6.2} ry={15.5} fill={fill(level('hamstrings'))} />)}
          {pair((s) => <Ellipse key={`c${s}`} cx={c + s * 8.5} cy={146} rx={5.2} ry={12.5} fill={fill(level('calves'))} />)}
        </>
      ) : (
        <>
          {pair((s) => <Path key={`p${s}`} d={`M${c + s * 1} 30 L${c + s * 13.5} 30 Q${c + s * 17.5} 40 ${c + s * 14} 47 Q${c + s * 7} 50.5 ${c + s * 1} 47.5 Z`} fill={fill(level('chest'))} />)}
          <Rect x={c - 6} y={50} width={12} height={26} rx={4} fill={fill(level('abs'))} />
          {pair((s) => <Path key={`o${s}`} d={`M${c + s * 7.5} 50 L${c + s * 13.5} 49 Q${c + s * 15.5} 62 ${c + s * 12.5} 76 L${c + s * 7.5} 76 Z`} fill={fill(level('obliques'))} />)}
          {pair((s) => <Ellipse key={`hf${s}`} cx={c + s * 7} cy={84} rx={3} ry={4} fill={fill(level('hipFlexors'))} />)}
          {pair((s) => <Ellipse key={`q${s}`} cx={c + s * 8.8} cy={108} rx={6.4} ry={17.5} fill={fill(level('quads'))} />)}
          {pair((s) => <Ellipse key={`a${s}`} cx={c + s * 2.6} cy={101} rx={2.2} ry={9} fill={fill(level('adductors'))} />)}
          {pair((s) => <Ellipse key={`sh${s}`} cx={c + s * 8.5} cy={147} rx={4.4} ry={13} fill={fill(level('calves'))} />)}
        </>
      )}
    </>
  );
}

export function MuscleMap({ primary, secondary, color, width = 260 }: { primary: Muscle[]; secondary: Muscle[]; color: string; width?: number }) {
  const { colors, spacing } = useTheme();
  const level = (...ms: Muscle[]): Level => (ms.some((m) => primary.includes(m)) ? 2 : ms.some((m) => secondary.includes(m)) ? 1 : 0);
  const height = Math.round((width * 172) / 200);
  const label = `Muscles worked. Main: ${primary.map((m) => MUSCLE_NAMES[m]).join(', ')}${secondary.length ? `. Also: ${secondary.map((m) => MUSCLE_NAMES[m]).join(', ')}` : ''}.`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ alignItems: 'center', gap: spacing.xs }}>
      <Svg width={width} height={height} viewBox="0 0 200 172">
        <Figure ox={0} back={false} level={level} on={color} mid={`${color}66`} off={colors.track} base={colors.border} />
        <Figure ox={100} back level={level} on={color} mid={`${color}66`} off={colors.track} base={colors.border} />
      </Svg>
      <View style={{ flexDirection: 'row', width }}>
        <AppText variant="caption" tone="tertiary" align="center" style={{ flex: 1 }}>Front</AppText>
        <AppText variant="caption" tone="tertiary" align="center" style={{ flex: 1 }}>Back</AppText>
      </View>
    </View>
  );
}
