import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { AppText, Card, Icon, SegmentedControl, type IconName } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, mix } from '@/theme/color';
import { FEATURE_MAP } from '@/features/registry/features';
import { guideFor } from './guides';
import { EXERCISE_ASSETS, verifiedClip } from './anim/registry';
import { canRender3D, ClipDemo } from './anim/ClipDemo';
import type { Palette } from './anim/bodyMaterial';
import type { CameraAngle, Clip } from './anim/types';
import type { Exercise } from './types';

/** Frames per second while playing. Posing the figure takes well under a millisecond. */
const FPS = 60;

const ANGLES: { value: CameraAngle; label: string }[] = [
  { value: 'threeQuarter', label: '3/4 view' },
  { value: 'side', label: 'Side' },
  { value: 'front', label: 'Front' },
];

/** Whether an exercise has a demonstration entry (verified, or honestly marked as in production). */
export function hasDemo(id: string): boolean {
  return id in EXERCISE_ASSETS;
}

/** The animated demonstration for a built-in exercise, or a plain note if it is not verified yet. */
export function ExerciseDemo({ exercise }: { exercise: Exercise }) {
  const clip = verifiedClip(exercise.id);
  if (!clip) return <DemoInProduction />;
  return <VerifiedDemo exercise={exercise} clip={clip} />;
}

function DemoInProduction() {
  const { colors, spacing } = useTheme();
  const color = FEATURE_MAP.gym.color;
  return (
    <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: mix(colors.surface, color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="play" size={18} color={ensureContrast(color, colors.surface, 3)} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">3D demonstration in production</AppText>
        <AppText variant="caption" tone="secondary">
          Every demonstration is being rebuilt as an accurate 3D animation. This one hasn’t passed its checks yet, so it isn’t shown. Follow the steps below for now. (Roadmap phase 5: design polish.)
        </AppText>
      </View>
    </Card>
  );
}

function usePalette(): { palette: Palette; background: string } {
  const { colors, scheme } = useTheme();
  return useMemo(() => {
    const bg = colors.surfaceRaised;
    const gym = ensureContrast(FEATURE_MAP.gym.color, bg, 2.2);
    const dark = scheme === 'dark';
    const ink = colors.text;
    const body = dark ? mix(ink, '#FFFFFF', 0.4) : mix(bg, ink, 0.16);
    const bodyFar = mix(bg, ink, dark ? 0.34 : 0.15);
    const palette: Palette = {
      body, bodyFar,
      bodyLine: mix(bg, ink, 0.45), hair: mix(bg, ink, 0.5), shorts: dark ? mix(bg, '#000000', 0.35) : mix(bg, ink, 0.7),
      shoe: mix(bg, ink, 0.6), sole: mix(bg, ink, 0.86),
      work: gym, work2: mix(body, gym, dark ? 0.45 : 0.4), workFar: mix(bodyFar, gym, 0.55), work2Far: mix(bodyFar, gym, 0.28),
      // Equipment: dark plates and frame, bright steel, a black pad.
      kit: mix(bg, '#000000', 0.25), kitDark: mix(bg, '#000000', 0.45), kitLight: mix(bg, '#FFFFFF', 0.68),
      pad: mix(bg, '#000000', 0.3), frame: mix(bg, ink, 0.12), floor: mix(bg, ink, 0.1),
      hi: '#FFFFFF', shade: '#000000',
    };
    return { palette, background: bg };
  }, [colors, scheme]);
}

function VerifiedDemo({ exercise, clip }: { exercise: Exercise; clip: Clip }) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const muscles = useMemo(() => {
    const g = guideFor(exercise.id);
    return { primary: g?.primary ?? [], secondary: g?.secondary ?? [] };
  }, [exercise.id]);
  const { palette, background } = usePalette();
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [loop, setLoop] = useState(true);
  const [showMuscles, setShowMuscles] = useState(true);
  const [angle, setAngle] = useState<CameraAngle>('threeQuarter');
  const [full, setFull] = useState(false);
  const [t, setT] = useState(0);
  const [focused, setFocused] = useState(true);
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

  const running = playing && focused && active && use3D;
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    clock.current.last = 0;
    clock.current.t = t;
    const tick = (now: number) => {
      const c = clock.current;
      if (c.last === 0) c.last = now;
      const dt = now - c.last;
      if (dt >= 1000 / FPS - 2) {
        c.last = now;
        const next = c.t + dt / (clip.seconds * 1000 * (slow ? 2 : 1));
        if (next >= 1 && !loop) {
          // One repetition done: stop back at the start position.
          c.t = 0; setT(0); setPlaying(false);
          return;
        }
        c.t = next % 1;
        setT(c.t);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `t` is read only when (re)starting, so playback resumes where it paused.
  }, [running, slow, loop, clip]);

  const restart = () => { clock.current.t = 0; setT(0); setPlaying(true); };
  const label = `Animated demonstration of ${exercise.name.toLowerCase()}. The main working muscles are highlighted.`;

  const stage = (key: string) => (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', aspectRatio: clip.aspect, backgroundColor: background }}>
      {use3D ? (
        <ClipDemo
          key={key}
          clip={clip}
          muscles={muscles}
          t={t}
          angle={angle}
          showMuscles={showMuscles}
          palette={palette}
          background={background}
          onFail={() => setUse3D(false)}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg }}>
          <AppText tone="secondary" align="center">This device can’t draw 3D graphics, so the demonstration can’t be shown here. The steps below explain the movement.</AppText>
        </View>
      )}
    </View>
  );

  const controls = (
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <RoundButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause demonstration' : 'Play demonstration'} onPress={() => setPlaying((p) => !p)} />
        <RoundButton icon="reset" label="Restart demonstration" onPress={restart} />
        <View style={{ flex: 1 }} />
        <ToggleChip label="0.5×" a11y="Slow motion" on={slow} onPress={() => setSlow((v) => !v)} />
        <ToggleChip icon="repeat" a11y="Loop" on={loop} onPress={() => setLoop((v) => !v)} />
        <ToggleChip icon={showMuscles ? 'eye' : 'eyeOff'} label="Muscles" a11y="Show muscles" on={showMuscles} onPress={() => setShowMuscles((v) => !v)} />
        {full ? null : <RoundButton icon="expand" label="Full screen" onPress={() => setFull(true)} />}
      </View>
      <SegmentedControl options={ANGLES} value={angle} onChange={setAngle} />
      <AppText variant="caption" tone="tertiary">
        {showMuscles ? 'Bright green: main muscles. Pale green: assisting muscles. Highlights show the target muscles, not measured effort.' : 'Muscle highlights are off.'}
      </AppText>
    </View>
  );

  return (
    <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceRaised }}>
      {full ? (
        <View style={{ width: '100%', aspectRatio: clip.aspect, alignItems: 'center', justifyContent: 'center' }}>
          <AppText tone="tertiary">Playing full screen</AppText>
        </View>
      ) : stage('inline')}
      {full ? null : controls}
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
            <AppText variant="title" style={{ flex: 1 }}>{exercise.name}</AppText>
            <RoundButton icon="close" label="Close full screen" onPress={() => setFull(false)} />
          </View>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            {full ? stage('full') : null}
            {controls}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors, scheme } = useTheme();
  const bg = mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.08 : 0.07);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: bg,
        opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon name={icon} size={16} color={colors.text} />
    </Pressable>
  );
}

function ToggleChip({ label, icon, a11y, on, onPress }: { label?: string; icon?: IconName; a11y: string; on: boolean; onPress: () => void }) {
  const { colors, scheme } = useTheme();
  const gym = FEATURE_MAP.gym.color;
  const ink = on ? ensureContrast(gym, colors.surface, 3) : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={a11y}
      accessibilityState={{ checked: on }}
      aria-checked={on}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        height: 32, paddingHorizontal: label ? 10 : 9, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 5,
        backgroundColor: on ? mix(colors.surfaceRaised, gym, 0.22) : mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.08 : 0.07),
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={14} color={ink} /> : null}
      {label ? <AppText variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }} color={ink}>{label}</AppText> : null}
    </Pressable>
  );
}
