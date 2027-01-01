import React, { useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { AppText, Button, Notice, Screen, ScreenHeader } from '@/components';
import { CLOUD_AUTH_CONFIGURED, FriendlyError, openRecoveryLink } from '@/services/auth';
import { friendlyError } from '@/features/account/errors';
import { NewPasswordForm } from '@/features/account/NewPasswordForm';
import { parseAuthLink } from '@/features/account/resetLink';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';

/**
 * Opened by the link in a password-reset email (allward://reset-password…).
 * The link signs this phone in to the account for the reset; then the person
 * chooses a new password.
 */
export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const link = useMemo(() => parseAuthLink(url), [url]);
  const [state, setState] = useState<{ status: 'opening' | 'ready' | 'failed'; email?: string | null; message?: string }>({ status: 'opening' });

  useEffect(() => {
    let live = true;
    if (!CLOUD_AUTH_CONFIGURED) return;
    if (link.kind === 'none' || link.kind === 'error') return;
    openRecoveryLink(link)
      .then((email) => { if (live) setState({ status: 'ready', email }); })
      .catch((err) => { if (live) setState({ status: 'failed', message: err instanceof FriendlyError ? err.message : friendlyError(err) }); });
    return () => { live = false; };
  }, [link]);

  const header = <ScreenHeader title="Choose a new password" />;
  const askAgain = <Button label="Send a new reset email" onPress={() => router.replace('/forgot-password')} />;

  if (!CLOUD_AUTH_CONFIGURED) {
    return (
      <Screen header={header}>
        <Notice icon="info" title="Not available in this preview" message={CLOUD_UNAVAILABLE_REASON ?? ''} />
      </Screen>
    );
  }
  if (link.kind === 'error' || state.status === 'failed') {
    return (
      <Screen header={header}>
        <Notice icon="warning" tone="warning" title="This link didn’t work" message={link.kind === 'error' ? link.message : state.message ?? ''} />
        {askAgain}
      </Screen>
    );
  }
  if (link.kind === 'none') {
    return (
      <Screen header={header}>
        <Notice icon="info" title="Open the link from your email" message="To reset your password, ask for a reset email, then open its link on this phone." />
        {askAgain}
      </Screen>
    );
  }
  if (state.status === 'opening') {
    return (
      <Screen header={header}>
        <AppText tone="secondary">Opening your reset link…</AppText>
      </Screen>
    );
  }
  return (
    <Screen header={header}>
      <AppText tone="secondary">{state.email ? `For ${state.email}.` : 'For your ALLWARD account.'} Choose a password you don’t use anywhere else.</AppText>
      <NewPasswordForm email={state.email ?? null} />
    </Screen>
  );
}
