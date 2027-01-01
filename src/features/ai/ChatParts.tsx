import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { AppText, Badge, Button, Icon, type IconName } from '@/components';
import { FEATURE_MAP } from '@/features/registry/features';
import { usePlanner, usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import type { AiMessage } from './logic';
import { PROPOSAL_FEATURE, PROPOSAL_LABEL, proposalClash, proposalDetail, proposalTitle, type StoredProposal } from './proposals';

const KIND_ICON: Record<StoredProposal['kind'], IconName> = { event: 'calendar', task: 'tasks', habit: 'repeat', goal: 'target' };

/** One suggestion: what it is, any clash with the calendar, and Add / Dismiss. */
export function ProposalCard({ proposal, onAdd, onDismiss }: { proposal: StoredProposal; onAdd: () => void; onDismiss: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const events = usePlanner((s) => s.events);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const feature = PROPOSAL_FEATURE[proposal.kind];
  const featureOn = enabled.includes(feature);
  const clash = proposalClash(proposal, events);
  const done = proposal.status !== 'new';
  return (
    <View
      accessibilityLabel={`Suggestion: ${PROPOSAL_LABEL[proposal.kind]}, ${proposalTitle(proposal)}, ${proposalDetail(proposal)}`}
      style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, opacity: proposal.status === 'dismissed' ? 0.55 : 1 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Icon name={KIND_ICON[proposal.kind]} size={18} color={colors.accentText} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong" numberOfLines={2}>{proposalTitle(proposal)}</AppText>
          <AppText variant="caption" tone="secondary">{proposalDetail(proposal)}</AppText>
        </View>
        <Badge label={PROPOSAL_LABEL[proposal.kind]} />
      </View>
      {proposal.kind === 'goal' && proposal.milestones.length ? (
        <AppText variant="caption" tone="secondary">{proposal.milestones.map((m, i) => `${i + 1}. ${m}`).join('\n')}</AppText>
      ) : null}
      {clash && !done ? <AppText variant="caption" tone="warning">Overlaps “{clash}” in your calendar</AppText> : null}
      {!featureOn && !done ? <AppText variant="caption" tone="tertiary">Turn on {FEATURE_MAP[feature].name} in Settings to add this.</AppText> : null}
      {proposal.status === 'added' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="circleCheck" size={16} color={colors.accentText} />
          <AppText variant="caption" tone="accent">Added</AppText>
        </View>
      ) : proposal.status === 'dismissed' ? (
        <AppText variant="caption" tone="tertiary">Dismissed</AppText>
      ) : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label="Add" icon="plus" size="sm" full={false} disabled={!featureOn} onPress={onAdd} />
          <Button label="Dismiss" variant="ghost" size="sm" full={false} onPress={onDismiss} />
        </View>
      )}
    </View>
  );
}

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
