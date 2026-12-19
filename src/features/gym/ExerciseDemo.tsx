import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, mix } from '@/theme/color';
import { FEATURE_MAP } from '@/features/registry/features';
import { DEFAULT_BOX, demoShapes, segmentsFor, stillTime, type Shape, type Tone } from './demoRig';
import { EXERCISE_DEMOS } from './demos';
import { guideFor } from './guides';
import type { Exercise } from './types';

/** Frames drawn per second. Plenty for these movements and kind to the battery. */
const FPS = 30;

export function hasDemo(id: string): boolean {
  return id in EXERCISE_DEMOS;
}

/** A looping animated demonstration of a built-in exercise, with pause and slow motion. */
export function ExerciseDemo({ exercise }: { exercise: Exercise }) {
  const { colors, scheme, spacing, radius } = useTheme();
  const demo = EXERCISE_DEMOS[exercise.id];
  const work = useMemo(() => (demo ? demo.work ?? segmentsFor(guideFor(exercise.id)?.primary ?? []) : []), [demo, exercise.id]);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [t, setT] = useState(() => (demo ? stillTime(demo) : 0));
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const clock = useRef({ t: 0, last: 0 });

  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce && !cancelled) setPlaying(false);
    }).catch(() => {});
    return () => { cancelled = true; sub.remove(); };
  }, []);

  const running = !!demo && playing && focused && active;
  useEffect(() => {
    if (!running || !demo) return;
    let raf = 0;
    clock.current.last = 0;
    clock.current.t = t;
    const tick = (now: number) => {
      const c = clock.current;
      if (c.last === 0) c.last = now;
      const dt = now - c.last;
      if (dt >= 1000 / FPS) {
        c.last = now;
        c.t = (c.t + dt / (demo.ms * (slow ? 2 : 1))) % 1;
        setT(c.t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `t` is read only when (re)starting, so playback resumes where it paused.
  }, [running, demo, slow]);

  const palette = useMemo<Record<Tone, string>>(() => {
    const bg = colors.surfaceRaised;
    const gym = ensureContrast(FEATURE_MAP.gym.color, bg, 2.2);
    const dark = scheme === 'dark';
    return {
      body: mix(bg, colors.text, dark ? 0.78 : 0.62),
      bodyFar: mix(bg, colors.text, dark ? 0.36 : 0.3),
      work: gym,
      workFar: mix(bg, gym, 0.55),
      kit: mix(bg, colors.textTertiary, dark ? 0.9 : 0.75),
      kitDark: mix(bg, colors.text, dark ? 0.16 : 0.14),
      floor: mix(bg, colors.text, dark ? 0.12 : 0.1),
    };
  }, [colors, scheme]);

  if (!demo) return null;
  const chipBg = mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.08 : 0.07);
  const shapes = demoShapes(demo, t, work);
  const box = demo.box ?? DEFAULT_BOX;

  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceRaised }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Animated demonstration of ${exercise.name.toLowerCase()}${work.length ? '. The main working muscles are highlighted' : ''}.`}
        style={{ width: '100%', aspectRatio: box[2] / box[3] }}
      >
        <Svg width="100%" height="100%" viewBox={box.join(' ')}>
          {shapes.map((s, i) => renderShape(s, i, palette))}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.sm, paddingBottom: spacing.sm }}>
        <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>{work.length ? 'Green shows the main muscles working.' : 'Watch the movement, then follow the steps below.'}</AppText>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Slow motion"
          accessibilityState={{ checked: slow }}
          aria-checked={slow}
          onPress={() => setSlow((v) => !v)}
          hitSlop={6}
          style={({ pressed }) => ({
            height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: 'center',
            backgroundColor: slow ? mix(colors.surfaceRaised, FEATURE_MAP.gym.color, 0.22) : chipBg,
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <AppText variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }} color={slow ? ensureContrast(FEATURE_MAP.gym.color, colors.surface, 3) : colors.textSecondary}>0.5×</AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause demonstration' : 'Play demonstration'}
          onPress={() => setPlaying((p) => !p)}
          hitSlop={6}
          style={({ pressed }) => ({
            width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: chipBg,
            opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.94 : 1 }],
          })}
        >
          <Icon name={playing ? 'pause' : 'play'} size={16} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

function renderShape(s: Shape, key: number, p: Record<Tone, string>) {
  const c = p[s.tone];
  if (s.type === 'circle') return <Circle key={key} cx={s.cx} cy={s.cy} r={s.r} fill={c} />;
  if (s.type === 'line') return <Line key={key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={s.w} strokeLinecap="round" />;
  return (
    <Path
      key={key}
      d={s.d}
      fill={s.fill === false ? 'none' : c}
      stroke={s.stroke ? c : undefined}
      strokeWidth={s.stroke || undefined}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  );
}
