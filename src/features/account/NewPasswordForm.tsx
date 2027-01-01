import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Notice, TextField } from '@/components';
import { FriendlyError, setNewPassword, validatePassword } from '@/services/auth';
import { settleAfterSignIn } from '@/services/backup';
import { friendlyError } from './errors';
import { validateNewPassword } from './resetLink';

/**
 * The last step of a password reset: this phone is already signed in to the
 * account (from the email's link or code); choose the new password, then carry
 * on as after a normal sign-in (restore or link the backup).
 */
export function NewPasswordForm({ email, before }: { email: string | null; before?: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string | null; confirm?: string | null; form?: string | null }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const finish = async () => {
    setBusy('Checking for your backup…');
    setErrors({});
    try {
      const outcome = await settleAfterSignIn();
      if (outcome === 'choose') router.replace('/account-sync');
      else if (outcome === 'needsOnboarding') router.replace('/onboarding');
      else if (outcome === 'restored') router.replace('/');
      else router.replace('/settings/account');
    } catch (err) {
      setErrors({ form: err instanceof FriendlyError ? err.message : friendlyError(err) });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    const v = validateNewPassword(password, confirm, validatePassword);
    setErrors(v);
    if (v.password || v.confirm) return;
    setBusy('Saving your new password…');
    try {
      if (before) await before();
      await setNewPassword(password);
      setDone(true);
      setBusy(null);
      await finish();
    } catch (err) {
      setErrors({ form: err instanceof FriendlyError ? err.message : friendlyError(err) });
    } finally {
      setBusy(null);
    }
  };

  if (done) {
    return (
      <>
        <Notice icon="check" title="Password changed" message={`You’re signed in${email ? ` as ${email}` : ''}. Use the new password next time you sign in.`} />
        {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
        <Button label="Continue" onPress={finish} loading={!!busy} />
      </>
    );
  }

  return (
    <>
      <TextField label="New password" icon="lock" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="••••••••" error={errors.password} hint="At least 8 characters with letters and numbers." />
      <TextField label="Type it again" icon="lock" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" placeholder="••••••••" error={errors.confirm} />
      {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
      <Button label="Save new password" onPress={save} loading={!!busy} />
      {busy ? <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{busy}</AppText> : null}
    </>
  );
}
