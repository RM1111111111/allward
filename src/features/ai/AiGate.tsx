import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Notice } from '@/components';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import { AI_AVAILABLE } from '@/services/ai';
import { useAi, useSession } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { aiErrorMessage, remaining, resetLabel } from './logic';

/** Why ALLWARD AI can't be used right now, or null when it can. */
export function useAiBlocker(): 'unavailable' | 'signed_out' | 'no_consent' | 'no_messages' | null {
  const status = useSession((s) => s.status);
  const consentAt = useAi((s) => s.consentAt);
  const quota = useAi((s) => s.quota);
  if (!AI_AVAILABLE) return 'unavailable';
  if (status !== 'signedIn') return 'signed_out';
  if (!consentAt) return 'no_consent';
  if (remaining(quota, new Date()) === 0) return 'no_messages';
  return null;
}

/** Explains, honestly, what's needed before an AI tool can run. Renders nothing when ready. */
export function AiGate() {
  const { spacing } = useTheme();
  const blocker = useAiBlocker();
  if (!blocker) return null;
  if (blocker === 'unavailable') return <Notice icon="monitor" title="Works in the phone app" message={CLOUD_UNAVAILABLE_REASON ?? aiErrorMessage('unavailable')} />;
  if (blocker === 'no_messages') return <Notice icon="clock" tone="warning" message={aiErrorMessage('daily_limit', resetLabel(new Date()))} />;
  return (
    <View style={{ gap: spacing.md }}>
      <Notice
        icon={blocker === 'signed_out' ? 'user' : 'sparkles'}
        title={blocker === 'signed_out' ? 'Sign in to use ALLWARD AI' : 'Turn on ALLWARD AI first'}
        message={blocker === 'signed_out' ? 'ALLWARD AI needs an account so your daily messages can be counted.' : 'Read how it works and turn it on in the AI tab. You choose what it can see.'}
      />
      <Button
        label={blocker === 'signed_out' ? 'Sign in or create an account' : 'Open ALLWARD AI'}
        variant="secondary"
        size="md"
        onPress={() => router.push(blocker === 'signed_out' ? '/sign-in' : '/ai')}
      />
    </View>
  );
}
