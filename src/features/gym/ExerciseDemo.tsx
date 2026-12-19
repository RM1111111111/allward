import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Pressable, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, mix } from '@/theme/color';
import { FEATURE_MAP } from '@/features/registry/features';
import { loopMs, stillTime, type Tone } from './demoRig';
import { demoShapes, demoView, type DemoMuscles, type Shape } from './demoArt';
import { EXERCISE_DEMOS } from './demos';
import { guideFor } from './guides';
import { canRender3D, HumanDemo } from './human/HumanDemo';
import type { Exercise } from './types';

/** Frames drawn per second. Plenty for these movements and kind to the battery. */
/** Frame rate: the 3D figure is cheap to pose (well under a millisecond), so it runs at full rate; the drawn fallback is capped lower. */
const FPS_3D = 60;
const FPS_2D = 30;

export function hasDemo(id: string): boolean {
  return id in EXERCISE_DEMOS;
}

/** A looping animated demonstration of a built-in exercise, with pause and slow motion. */
export function ExerciseDemo({ exercise }: { exercise: Exercise }) {
  const { colors, scheme, spacing, radius } = useTheme();
  const demo = EXERCISE_DEMOS[exercise.id];
  const muscles = useMemo<DemoMuscles>(() => {
    const g = guideFor(exercise.id);
    return { primary: g?.primary ?? [], secondary: g?.secondary ?? [] };
  }, [exercise.id]);
  // The framing and which muscles get painted, worked out once per exercise.
  const view = useMemo(() => (demo ? demoView(demo, muscles) : undefined), [demo, muscles]);
  const shown = view?.painted ?? [];
  const helping = shown.some((m) => !muscles.primary.includes(m));
  const working = shown.some((m) => muscles.primary.includes(m));
  const spotId = `demoSpot${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [t, setT] = useState(() => (demo ? stillTime(demo) : 0));
  const [focused, setFocused] = useState(true);
  // The realistic 3D figure where the device can draw it; the drawn figure otherwise.
  const [use3D, setUse3D] = useState(() => canRender3D());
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
      if (dt >= 1000 / (use3D ? FPS_3D : FPS_2D) - 2) {
        c.last = now;
        c.t = (c.t + dt / (loopMs(demo) * (slow ? 2 : 1))) % 1;
        setT(c.t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `t` is read only when (re)starting, so playback resumes where it paused.
  }, [running, demo, slow, use3D]);

  const palette = useMemo<Record<Tone, string>>(() => {
    const bg = colors.surfaceRaised;
    const gym = ensureContrast(FEATURE_MAP.gym.color, bg, 2.2);
    const dark = scheme === 'dark';
    const ink = colors.text;
    // A clean pale mannequin: near-white on the dark card, light grey on the light one.
    const body = dark ? mix(ink, '#FFFFFF', 0.4) : mix(bg, ink, 0.16);
    const bodyFar = mix(bg, ink, dark ? 0.34 : 0.15);
    return {
      body,
      bodyFar,
      // Dark mode: outlines a shade darker than the card, like a cut-out; light mode: a soft ink line.
      bodyLine: dark ? mix(bg, '#000000', 0.5) : mix(bg, ink, 0.45),
      hair: mix(bg, ink, dark ? 0.22 : 0.7),
      shorts: mix(bg, ink, dark ? 0.2 : 0.62),
      shoe: mix(bg, ink, dark ? 0.3 : 0.6),
      sole: mix(bg, ink, dark ? 0.86 : 0.04),
      work: gym,
      work2: mix(body, gym, dark ? 0.45 : 0.4),
      workFar: mix(bodyFar, gym, 0.55),
      work2Far: mix(bodyFar, gym, 0.28),
      kit: mix(bg, ink, dark ? 0.32 : 0.5),
      kitDark: mix(bg, ink, dark ? 0.17 : 0.55),
      kitLight: mix(bg, ink, dark ? 0.62 : 0.32),
      pad: mix(bg, ink, dark ? 0.15 : 0.6),
      frame: mix(bg, ink, dark ? 0.3 : 0.4),
      floor: mix(bg, ink, dark ? 0.12 : 0.1),
      // Light and shade are applied with low opacity on top of the colours above.
      hi: '#FFFFFF',
      shade: '#000000',
    };
  }, [colors, scheme]);
  // A soft pool of light behind the figure that fades into the card (no seam at the edges).
  const spot = { inner: mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.05 : 0.035), outer: colors.surfaceRaised };

  if (!demo || !view) return null;
  const chipBg = mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.08 : 0.07);
  const shapes = use3D ? [] : demoShapes(demo, t, muscles);
  const box = view.box;

  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceRaised }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Animated demonstration of ${exercise.name.toLowerCase()}${working ? '. The main working muscles are highlighted' : ''}.`}
        style={{ width: '100%', aspectRatio: box[2] / box[3] }}
      >
        {use3D ? (
          <HumanDemo
            key={`${exercise.id}-${scheme}`}
            demo={demo}
            muscles={muscles}
            t={t}
            palette={palette}
            background={colors.surfaceRaised}
            onFail={() => setUse3D(false)}
          />
        ) : (
        <Svg width="100%" height="100%" viewBox={box.join(' ')}>
          <Defs>
            <RadialGradient id={spotId} cx="50%" cy="42%" rx="62%" ry="62%">
              <Stop offset="0" stopColor={spot.inner} />
              <Stop offset="1" stopColor={spot.outer} />
            </RadialGradient>
          </Defs>
          <Rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill={`url(#${spotId})`} />
          {shapes.map((s, i) => renderShape(s, i, palette, spotId))}
        </Svg>
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.sm, paddingBottom: spacing.sm }}>
        <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>{working ? (helping ? 'Bright green: main muscles. Pale green: helping muscles.' : 'Green shows the main muscles working.') : 'Watch the movement, then follow the steps below.'}</AppText>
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

function renderShape(s: Shape, key: number, p: Record<Tone, string>, prefix: string) {
  const c = p[s.tone];
  const opacity = s.opacity;
  if (s.type === 'circle') return <Circle key={key} cx={s.cx} cy={s.cy} r={s.r} fill={c} opacity={opacity} />;
  if (s.type === 'ellipse') {
    return <Ellipse key={key} cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} fill={c} opacity={opacity} transform={s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : undefined} />;
  }
  if (s.type === 'line') return <Line key={key} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={s.w} strokeLinecap="round" opacity={opacity} />;
  // Shading ramps and clipping outlines get their own ids, one per shape.
  const gradId = s.grad ? `${prefix}g${key}` : undefined;
  const clipId = s.clip ? `${prefix}c${key}` : undefined;
  return (
    <React.Fragment key={key}>
      {(s.grad || s.clip) && (
        <Defs>
          {s.grad && (
            <LinearGradient id={gradId} gradientUnits="userSpaceOnUse" x1={s.grad.x1} y1={s.grad.y1} x2={s.grad.x2} y2={s.grad.y2}>
              {s.grad.stops.map((g, i) => <Stop key={i} offset={g.o} stopColor={p[g.tone]} stopOpacity={g.a} />)}
            </LinearGradient>
          )}
          {s.clip && <ClipPath id={clipId}><Path d={s.clip} /></ClipPath>}
        </Defs>
      )}
      <Path
        d={s.d}
        fill={s.fill === false ? 'none' : gradId ? `url(#${gradId})` : c}
        stroke={s.stroke ? p[s.strokeTone ?? s.tone] : undefined}
        strokeWidth={s.stroke || undefined}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={opacity}
        clipPath={clipId ? `url(#${clipId})` : undefined}
      />
    </React.Fragment>
  );
}
