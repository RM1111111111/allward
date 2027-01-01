import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { AppText, Button, Notice, Screen, ScreenHeader, TextField } from '@/components';
import { CLOUD_AUTH_CONFIGURED, FriendlyError, sendPasswordReset, validateEmail, verifyRecoveryCode } from '@/services/auth';
import { friendlyError } from '@/features/account/errors';
import { NewPasswordForm } from '@/features/account/NewPasswordForm';
import { normaliseResetCode, validateResetCode } from '@/features/account/resetLink';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';

/** Where the email's link opens: the reset screen in this app. */
const RESET_REDIRECT = () => Linking.createURL('/reset-password');

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; code?: string | null; form?: string | null }>({});
  const [busy, setBusy] = useState(false);

  const header = <ScreenHeader title="Reset password" />;

  if (!CLOUD_AUTH_CONFIGURED) {
    return (
      <Screen header={header}>
        <Notice icon="info" title="Not available in this preview" message={CLOUD_UNAVAILABLE_REASON ?? ''} />
      </Screen>
    );
  }

  const send = async () => {
    const e = validateEmail(email);
    setErrors({ email: e });
    if (e) return;
    setBusy(true);
    try {
      await sendPasswordReset(email, RESET_REDIRECT());
      setSentTo(email.trim());
    } catch (err) {
      setErrors({ form: err instanceof FriendlyError ? err.message : friendlyError(err) });
    } finally {
      setBusy(false);
    }
  };

  if (!sentTo) {
    return (
      <Screen header={header}>
        <AppText tone="secondary">Enter the email you use for ALLWARD. We’ll send you a link to choose a new password.</AppText>
        <TextField label="Email" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" error={errors.email} />
        {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
        <Button label="Send reset email" icon="mail" onPress={send} loading={busy} />
        <Button label="Back to sign in" variant="ghost" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <Notice icon="mail" title="Check your email"
        message={`If there’s an ALLWARD account for ${sentTo}, we’ve sent it an email. Open the link in it on this phone to choose a new password. It can take a minute to arrive; check your junk folder too.`} />
      <AppText variant="bodyStrong">Opened the email somewhere else?</AppText>
      <AppText variant="caption" tone="secondary">If the email has a code, enter it here with your new password.</AppText>
      <TextField label="Code from the email" icon="lock" value={code} onChangeText={(t) => setCode(normaliseResetCode(t))} keyboardType="number-pad" maxLength={10} placeholder="123456" error={errors.code} autoComplete="one-time-code" />
      <NewPasswordForm
        email={sentTo}
        before={async () => {
          const c = validateResetCode(code);
          setErrors({ code: c });
          if (c) throw new FriendlyError(c);
          await verifyRecoveryCode(sentTo, code);
        }}
      />
      <Button label="Send the email again" variant="ghost" onPress={send} loading={busy} />
      {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
      <Button label="Use a different email" variant="ghost" onPress={() => { setSentTo(null); setCode(''); setErrors({}); }} />
    </Screen>
  );
}
