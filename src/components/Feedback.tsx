/** Empty, loading, error states, notices, modal sheet and confirmation dialog. */
import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

export function EmptyState({ icon, title, message, actionLabel, onAction }: { icon: IconName; title: string; message?: string; actionLabel?: string; onAction?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.xl, gap: spacing.md }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={colors.accentText} />
      </View>
      <AppText variant="heading" align="center">{title}</AppText>
      {message ? <AppText tone="secondary" align="center" style={{ maxWidth: 300 }}>{message}</AppText> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} full={false} size="md" icon="plus" style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function LoadingState({ label = 'Loading' }: { label?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: colors.background }} accessibilityLabel={label}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.md }} accessibilityRole="alert">
      <Icon name="warning" size={30} color={colors.danger} />
      <AppText variant="heading" align="center">{title}</AppText>
      {message ? <AppText tone="secondary" align="center">{message}</AppText> : null}
      {onRetry ? <Button label="Try again" onPress={onRetry} variant="secondary" full={false} size="md" /> : null}
    </View>
  );
}

/** Inline notice for honest status messages (e.g. "not connected yet"). */
export function Notice({ icon = 'info', title, message, tone = 'info' }: { icon?: IconName; title?: string; message: string; tone?: 'info' | 'warning' }) {
  const { colors, radius, spacing } = useTheme();
  const c = tone === 'warning' ? colors.warning : colors.textSecondary;
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
      <Icon name={icon} size={18} color={c} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <AppText variant="bodyStrong">{title}</AppText> : null}
        <AppText variant="caption" tone="secondary">{message}</AppText>
      </View>
    </View>
  );
}

/** Bottom sheet built on Modal (works on iOS, Android and web). */
export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: colors.overlay }} />
        <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '88%', paddingBottom: insets.bottom + spacing.md }}>
          <View style={{ alignItems: 'center', paddingTop: spacing.sm }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
          </View>
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.sm }}>
              <AppText variant="heading" style={{ flex: 1 }}>{title}</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={10}>
                <Icon name="close" size={22} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.lg }}>
            {children}
          </ScrollView>
          {footer ? <View style={{ paddingHorizontal: spacing.xl }}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ConfirmDialog({
  visible, title, message, confirmLabel = 'Confirm', destructive, onConfirm, onCancel,
}: { visible: boolean; title: string; message?: string; confirmLabel?: string; destructive?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 360, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md }}>
          <AppText variant="heading">{title}</AppText>
          {message ? <AppText tone="secondary">{message}</AppText> : null}
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            <Button label={confirmLabel} onPress={onConfirm} variant={destructive ? 'danger' : 'primary'} size="md" />
            <Button label="Cancel" onPress={onCancel} variant="ghost" size="md" />
          </View>
        </View>
      </View>
    </Modal>
  );
}
