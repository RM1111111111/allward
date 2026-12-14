/** Standard create/edit screen: header, scrolling form, save button, optional delete with confirmation. */
import React, { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Button';
import { ConfirmDialog } from './Feedback';
import { IconButton } from './IconButton';
import { Screen } from './Screen';
import { ScreenHeader, goBack } from './ScreenHeader';

export function FormScreen({
  title, saveLabel, onSave, fallback, onDelete, deleteTitle = 'Delete this?', deleteMessage = 'This cannot be undone.', children,
}: {
  title: string;
  saveLabel: string;
  /** Return an error message to block saving, or nothing to save and go back. */
  onSave: () => string | null | void;
  /** Route to go to if there is no screen to go back to. */
  fallback: string;
  onDelete?: () => void;
  deleteTitle?: string;
  deleteMessage?: string;
  children: React.ReactNode;
}) {
  const { spacing } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <Screen
      header={<ScreenHeader title={title} right={onDelete ? <IconButton icon="trash" label="Delete" onPress={() => setConfirm(true)} /> : undefined} />}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">{error}</AppText> : null}
          <Button label={saveLabel} onPress={() => { const e = onSave(); if (e) setError(e); else { setError(null); goBack(fallback); } }} />
        </View>
      }
    >
      {children}
      {onDelete ? (
        <ConfirmDialog visible={confirm} title={deleteTitle} message={deleteMessage} confirmLabel="Delete" destructive onCancel={() => setConfirm(false)}
          onConfirm={() => { setConfirm(false); onDelete(); goBack(fallback); }} />
      ) : null}
    </Screen>
  );
}
