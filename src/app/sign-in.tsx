import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Notice, Screen, ScreenHeader, SegmentedControl, TextField } from '@/components';
import { AuthNotConfiguredError, CLOUD_AUTH_CONFIGURED, signInWithEmail, signUpWithEmail, validateEmail, validatePassword } from '@/services/auth';

export default function SignIn() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null; form?: string | null }>({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = validateEmail(email);
    const p = mode === 'signup' ? validatePassword(password) : password ? null : 'Enter your password.';
    setErrors({ email: e, password: p });
    if (e || p) return;
    setBusy(true);
    try {
      await (mode === 'signin' ? signInWithEmail(email, password) : signUpWithEmail(email, password));
    } catch (err) {
      setErrors({ form: err instanceof AuthNotConfiguredError ? err.message : 'Sign-in failed. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<ScreenHeader largeTitle={mode === 'signin' ? 'Welcome back' : 'Create account'} subtitle="Sync ALLWARD across your devices." />}>
      <SegmentedControl value={mode} onChange={setMode} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]} />
      {!CLOUD_AUTH_CONFIGURED ? (
        <Notice icon="info" title="Cloud accounts are not connected yet" message="This build stores everything on this device. Account sign-in will work once the ALLWARD backend is set up. You can start now and link an account later." />
      ) : null}
      <TextField label="Email" icon="user" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" error={errors.email} />
      <TextField label="Password" icon="lock" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder="••••••••" error={errors.password} hint={mode === 'signup' ? 'At least 8 characters with letters and numbers.' : undefined} />
      {errors.form ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{errors.form}</AppText> : null}
      <Button label={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={busy} />
      <Button label="Continue on this device" variant="ghost" onPress={() => router.replace('/onboarding')} />
    </Screen>
  );
}
