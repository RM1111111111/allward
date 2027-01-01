import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Notice, Screen, ScreenHeader, SegmentedControl, TextField } from '@/components';
import { CLOUD_AUTH_CONFIGURED, FriendlyError, signInWithEmail, signUpWithEmail, validateEmail, validatePassword } from '@/services/auth';
import { settleAfterSignIn } from '@/services/backup';
import { friendlyError } from '@/features/account/errors';
import { parseBirthYear } from '@/features/groups/logic';
import { usePreferences } from '@/state';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';

type Mode = 'signin' | 'signup';

export default function SignIn() {
  const profile = usePreferences((s) => s.profile);
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState(profile?.name ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null; birthYear?: string | null; form?: string | null }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  /** Signed in, but deciding what to do with the backup failed (e.g. offline). */
  const [settleFailed, setSettleFailed] = useState(false);

  const settle = async () => {
    setBusy('Checking for your backup…');
    setErrors({});
    try {
      const outcome = await settleAfterSignIn();
      setSettleFailed(false);
      if (outcome === 'choose') router.replace('/account-sync');
      else if (outcome === 'needsOnboarding') router.replace('/onboarding');
      else if (outcome === 'restored') router.replace('/');
      else router.replace('/settings/account');
    } catch (err) {
      setSettleFailed(true);
      setErrors({ form: err instanceof FriendlyError ? err.message : friendlyError(err) });
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    const e = validateEmail(email);
    const p = mode === 'signup' ? validatePassword(password) : password ? null : 'Enter your password.';
    const year = mode === 'signup' ? parseBirthYear(birthYear) : null;
    const y = year && 'error' in year ? year.error : null;
    setErrors({ email: e, password: p, birthYear: y });
    if (e || p || y) return;
    setBusy(mode === 'signin' ? 'Signing in…' : 'Creating your account…');
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        setBusy(null);
        await settle();
        return;
      }
      const { needsConfirmation } = await signUpWithEmail(email, password, name || profile?.name, year && 'year' in year ? year.year : 0);
      if (needsConfirmation) {
        setSentTo(email.trim());
        setMode('signin');
        setPassword('');
      } else {
        setBusy(null);
        await settle();
        return;
      }
    } catch (err) {
      setErrors({ form: err instanceof FriendlyError ? err.message : friendlyError(err) });
    } finally {
      setBusy(null);
    }
  };

  if (!CLOUD_AUTH_CONFIGURED) {
    return (
      <Screen header={<ScreenHeader largeTitle="Your account" subtitle="Back up your data and use ALLWARD on a new phone." />}>
        <Notice icon="info" title="Not available in this preview" message={CLOUD_UNAVAILABLE_REASON ?? ''} />
        <Button label="Continue on this device" variant="ghost" onPress={() => router.replace(profile ? '/' : '/onboarding')} />
      </Screen>
    );
  }

  if (settleFailed) {
    return (
      <Screen header={<ScreenHeader largeTitle="You’re signed in" subtitle="One more step: checking for a backup of your data." />}>
        {errors.form ? <Notice icon="warning" tone="warning" message={errors.form} /> : null}
        <Button label="Try again" onPress={settle} loading={!!busy} />
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader largeTitle={mode === 'signin' ? 'Welcome back' : 'Create account'} subtitle="Back up your data and use ALLWARD on a new phone." />}>
      <SegmentedControl value={mode} onChange={(m) => { setMode(m); setErrors({}); }} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]} />
      {sentTo && mode === 'signin' ? (
        <Notice icon="mail" title="Check your email" message={`We sent a confirmation link to ${sentTo}. Open it, then come back here and sign in.`} />
      ) : null}
      {mode === 'signup' && !profile ? (
        <TextField label="Your name" icon="user" value={name} onChangeText={setName} maxLength={40} autoComplete="name" placeholder="What should we call you?" />
      ) : null}
      <TextField label="Email" icon="mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" error={errors.email} />
      <TextField label="Password" icon="lock" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="••••••••" error={errors.password} hint={mode === 'signup' ? 'At least 8 characters with letters and numbers.' : undefined} />
      {mode === 'signup' ? (
        <TextField label="Birth year" icon="calendar" value={birthYear} onChangeText={(t) => setBirthYear(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} placeholder="e.g. 2004" error={errors.birthYear}
          hint="ALLWARD accounts are for people 13 and over. Groups add extra safety for anyone under 18. Only the year is kept, and it can’t be changed later." />
      ) : null}
      {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
      <Button label={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={!!busy} />
      {mode === 'signin' ? (
        <Button label="Forgot password?" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/forgot-password', params: email.trim() ? { email: email.trim() } : {} })} />
      ) : null}
      {busy ? <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>{busy}</AppText> : null}
      <AppText variant="caption" tone="tertiary">
        Signed in, ALLWARD backs up your data to your private account so you can restore it on a new phone. Progress photos stay only on this phone. You can turn backup off at any time in Settings.
      </AppText>
      <Button label="Continue on this device" variant="ghost" onPress={() => router.replace(profile ? '/' : '/onboarding')} />
    </Screen>
  );
}
