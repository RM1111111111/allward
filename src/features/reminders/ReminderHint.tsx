import React from 'react';
import { AppText } from '@/components';
import { useNotificationPermission } from '@/hooks/useNotificationPermission';
import { usePreferences } from '@/state';
import { reminderTimeWarning, type ReminderCategory } from './logic';

/**
 * The line under a reminder time: why it won't arrive (notifications off,
 * category off, quiet hours, blocked by the phone), or what will happen.
 */
export function ReminderHint({ minute, category, info }: { minute: number | null; category: ReminderCategory; info: string }) {
  const prefs = usePreferences((s) => s.notifications);
  const { state } = useNotificationPermission();
  const warning = minute === null ? null
    : state === 'denied' ? 'Your phone is blocking notifications from ALLWARD. Allow them in your phone’s settings.'
      : reminderTimeWarning(minute, prefs, category);
  return <AppText variant="caption" tone={warning ? 'warning' : 'tertiary'}>{warning ?? info}</AppText>;
}
