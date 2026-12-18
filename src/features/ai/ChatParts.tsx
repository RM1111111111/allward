import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import type { AiMessage } from './logic';

/** One chat message. The person's own on the right, ALLWARD AI's on the left. */
export function ChatBubble({ message, onRetry }: { message: AiMessage; onRetry?: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const mine = message.role === 'user';
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: spacing.xs }}>
      {!mine ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="sparkles" size={14} color={colors.accentText} />
          <AppText variant="caption" tone="secondary">ALLWARD AI</AppText>
        </View>
      ) : null}
      <View
        accessible
        accessibilityLabel={`${mine ? 'You' : 'ALLWARD AI'}: ${message.text}`}
        style={{
          maxWidth: '88%',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderRadius: radius.lg,
          borderBottomRightRadius: mine ? 6 : radius.lg,
          borderBottomLeftRadius: mine ? radius.lg : 6,
          backgroundColor: mine ? colors.accent : colors.surface,
          opacity: message.failed ? 0.6 : 1,
        }}
      >
        <AppText selectable color={mine ? colors.onAccent : colors.text}>{message.text}</AppText>
      </View>
      {message.truncated ? <AppText variant="caption" tone="tertiary">Reply was cut short. Ask it to continue.</AppText> : null}
      {message.failed ? (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Not sent. Try again" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="reset" size={14} color={colors.warning} />
          <AppText variant="caption" tone="warning">Not sent · Tap to try again</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Three pulsing dots while ALLWARD AI writes. */
export function ThinkingBubble() {
  const { colors, radius, spacing } = useTheme();
  const anims = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = anims.map((a, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 160),
        Animated.timing(a, { toValue: 1, duration: 360, useNativeDriver: true }),
        Animated.timing(a, { toValue: 0.3, duration: 360, useNativeDriver: true }),
        Animated.delay((2 - i) * 160),
      ])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [anims]);
  return (
    <View accessible accessibilityLabel="ALLWARD AI is writing" style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.md + 2, borderRadius: radius.lg, borderBottomLeftRadius: 6, backgroundColor: colors.surface }}>
      {anims.map((a, i) => (
        <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textSecondary, opacity: a }} />
      ))}
    </View>
  );
}
