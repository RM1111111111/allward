import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Modal, PanResponder, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { AppText, Card, Icon, SegmentedControl, type IconName } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, mix } from '@/theme/color';
import { BRAND } from '@/theme/tokens';
import { FEATURE_MAP } from '@/features/registry/features';
import { guideFor } from './guides';
import { EXERCISE_ASSETS, verifiedClip } from './anim/registry';
import { canRender3D, ClipDemo } from './anim/ClipDemo';
import type { Palette } from './anim/bodyMaterial';
import type { ViewDirection } from './anim/camera';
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

/**
 * The stage is always a dark charcoal studio (in light mode too), so the matte grey figure,
 * the green highlights and the equipment look the same everywhere.
 */
function usePalette(): { palette: Palette; background: string } {
  const { colors, scheme } = useTheme();
  return useMemo(() => {
    const bg = scheme === 'dark' ? colors.surfaceRaised : BRAND.surface;
    const ink = BRAND.text;
    const gym = ensureContrast(FEATURE_MAP.gym.color, bg, 2.2);
    const body = mix(ink, bg, 0.19);
    const bodyFar = mix(bg, ink, 0.34);
    const palette: Palette = {
      body, bodyFar,
      bodyLine: mix(bg, ink, 0.45), hair: mix(bg, ink, 0.5), shorts: mix(bg, '#000000', 0.25),
      shoe: mix(bg, ink, 0.6), sole: mix(bg, ink, 0.86),
      // Emerald for the main muscles (the brand green, a shade deeper so it sits in the lighting), a soft green for helpers.
      work: mix(gym, '#000000', 0.2), work2: mix(body, gym, 0.42), workFar: mix(bodyFar, gym, 0.55), work2Far: mix(bodyFar, gym, 0.28),
      // Equipment: dark rubber plates and upholstery a shade lighter than the background (so
      // they never vanish into it), polished steel, a charcoal frame.
      kit: mix(bg, ink, 0.035), kitDark: mix(bg, '#000000', 0.4), kitLight: mix(bg, '#FFFFFF', 0.82),
      pad: mix(bg, ink, 0.025), frame: mix(bg, ink, 0.15), floor: mix(bg, ink, 0.07),
      hi: '#FFFFFF', shade: '#000000',
    };
    return { palette, background: bg };
  }, [colors, scheme]);
}

type Speed = '0.5' | '1' | '1.5';
const SPEEDS: { value: Speed; label: string }[] = [
  { value: '0.5', label: '0.5×' },
  { value: '1', label: '1×' },
  { value: '1.5', label: '1.5×' },
];
const NO_TURN: ViewDirection = { azimuth: 0, elevation: 0 };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

function VerifiedDemo({ exercise, clip }: { exercise: Exercise; clip: Clip }) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const muscles = useMemo(() => {
    const g = guideFor(exercise.id);
    return { primary: g?.primary ?? [], secondary: g?.secondary ?? [] };
  }, [exercise.id]);
  const { palette, background } = usePalette();
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<Speed>('1');
  const [loop, setLoop] = useState(true);
  const [showMuscles, setShowMuscles] = useState(true);
  const [angle, setAngleRaw] = useState<CameraAngle>('threeQuarter');
  const [turn, setTurn] = useState<ViewDirection>(NO_TURN);
  const [full, setFull] = useState(false);
  const [t, setT] = useState(0);
  const [focused, setFocused] = useState(true);
  const [use3D, setUse3D] = useState(() => canRender3D());
  const [active, setActive] = useState(AppState.currentState === 'active');
  const clock = useRef({ t: 0, last: 0 });
  const turnRef = useRef(turn);
  turnRef.current = turn;

  // Choosing an angle starts from its best view again.
  const setAngle = (a: CameraAngle) => { setAngleRaw(a); setTurn(NO_TURN); };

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
    const rate = Number(speed);
    const tick = (now: number) => {
      const c = clock.current;
      if (c.last === 0) c.last = now;
      const dt = now - c.last;
      if (dt >= 1000 / FPS - 2) {
        c.last = now;
        // Long gaps (a dropped frame, a busy moment) advance at most one frame's worth: no jumps.
        const step = Math.min(dt, 1000 / 20);
        const next = c.t + (step * rate) / (clip.seconds * 1000);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, speed, loop, clip]);

  const seek = (x: number) => { clock.current.t = x; setT(x); };
  const restart = () => { seek(0); setPlaying(true); };

  // Drag across the figure to turn the camera round it (up and down tilts it).
  const turnFrom = useRef(NO_TURN);
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { turnFrom.current = turnRef.current; },
    onPanResponderMove: (_, g) => setTurn({
      azimuth: turnFrom.current.azimuth - g.dx * 0.45,
      elevation: clamp(turnFrom.current.elevation + g.dy * 0.3, -60, 60),
    }),
  }), []);
  const turned = Math.abs(turn.azimuth) > 0.5 || Math.abs(turn.elevation) > 0.5;

  const label = `Animated demonstration of ${exercise.name.toLowerCase()}. ${clip.note ? clip.note + ' ' : ''}The main working muscles are highlighted. Drag to turn the camera.`;

  const stage = (key: string) => (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'turnLeft', label: 'Turn camera left' }, { name: 'turnRight', label: 'Turn camera right' }]}
      onAccessibilityAction={(e) => setTurn((v) => ({ ...v, azimuth: v.azimuth + (e.nativeEvent.actionName === 'turnLeft' ? 30 : -30) }))}
      style={{ width: '100%', aspectRatio: clip.aspect, backgroundColor: background }}
      {...(use3D ? pan.panHandlers : {})}
    >
      {use3D ? (
        <ClipDemo
          key={key}
          clip={clip}
          muscles={muscles}
          t={t}
          angle={angle}
          turn={turn}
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
    <View style={{ gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.md, paddingTop: spacing.xs }}>
      {clip.note ? <AppText variant="caption" tone="secondary">{clip.note}</AppText> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <RoundButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause demonstration' : 'Play demonstration'} onPress={() => setPlaying((p) => !p)} />
        <RoundButton icon="reset" label="Restart demonstration" onPress={restart} />
        <Progress t={t} phases={clip.phases} onSeek={seek} />
        {full ? null : <RoundButton icon="expand" label="Full screen" onPress={() => setFull(true)} />}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View style={{ width: 168 }} accessibilityLabel="Playback speed">
          <SegmentedControl options={SPEEDS} value={speed} onChange={setSpeed} />
        </View>
        <View style={{ flex: 1 }} />
        <ToggleChip icon="repeat" a11y="Loop" on={loop} onPress={() => setLoop((v) => !v)} />
        <ToggleChip icon={showMuscles ? 'eye' : 'eyeOff'} label="Muscles" a11y="Show muscles" on={showMuscles} onPress={() => setShowMuscles((v) => !v)} />
      </View>
      <SegmentedControl options={ANGLES} value={angle} onChange={setAngle} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 32 }}>
        <Icon name="rotate3d" size={14} color={colors.textTertiary} />
        <AppText variant="caption" tone="tertiary" style={{ flex: 1 }}>Drag sideways across the figure to turn the camera.</AppText>
        {turned ? <ToggleChip icon="reset" label="Reset view" a11y="Reset camera view" on={false} onPress={() => setTurn(NO_TURN)} role="button" /> : null}
      </View>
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
        <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
            <AppText variant="title" style={{ flex: 1 }}>{exercise.name}</AppText>
            <RoundButton icon="close" label="Close full screen" onPress={() => setFull(false)} />
          </View>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} scrollEnabled>
            {full ? stage('full') : null}
            {controls}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Where the repetition is, with the name of the current phase. Tap or click to jump. */
function Progress({ t, phases, onSeek }: { t: number; phases: Clip['phases']; onSeek: (t: number) => void }) {
  const { colors, scheme } = useTheme();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const gym = ensureContrast(FEATURE_MAP.gym.color, colors.surfaceRaised, 2.2);
  const phase = phases.find((p) => t < p.until) ?? phases[phases.length - 1];
  const pct = Math.round(t * 100);
  return (
    <Pressable
      accessibilityRole="progressbar"
      accessibilityLabel="Repetition progress"
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${phase?.label ?? ''}, ${pct}%` }}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${phase?.label ?? ''}, ${pct}%`}
      ref={ref}
      onPress={(e) => {
        // Page coordinates: the press may land on the label or the track inside.
        const px = e.nativeEvent.pageX;
        ref.current?.measure((_x: number, _y: number, w: number, _h: number, left: number) => { if (w > 0) onSeek(clamp((px - left) / w, 0, 0.999)); });
      }}
      hitSlop={{ top: 10, bottom: 10 }}
      style={{ flex: 1, gap: 6, justifyContent: 'center', minHeight: 36 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <AppText variant="caption" style={{ fontFamily: 'Inter_600SemiBold' }}>{phase?.label}</AppText>
        <AppText variant="caption" tone="tertiary">{pct}%</AppText>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: mix(colors.surfaceRaised, colors.text, scheme === 'dark' ? 0.12 : 0.1), overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${t * 100}%`, backgroundColor: gym, borderRadius: 2 }} />
        {phases.slice(0, -1).map((p) => (
          <View key={p.until} style={{ position: 'absolute', left: `${p.until * 100}%`, top: 0, bottom: 0, width: 1, backgroundColor: colors.surfaceRaised }} />
        ))}
      </View>
    </Pressable>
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

function ToggleChip({ label, icon, a11y, on, onPress, role = 'switch' }: { label?: string; icon?: IconName; a11y: string; on: boolean; onPress: () => void; role?: 'switch' | 'button' }) {
  const { colors, scheme } = useTheme();
  const gym = FEATURE_MAP.gym.color;
  const ink = on ? ensureContrast(gym, colors.surface, 3) : colors.textSecondary;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={a11y}
      accessibilityState={role === 'switch' ? { checked: on } : undefined}
      aria-checked={role === 'switch' ? on : undefined}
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
