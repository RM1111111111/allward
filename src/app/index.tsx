import { Redirect } from 'expo-router';
import { usePreferences } from '@/state';

/** Entry gate: new users see the welcome flow, returning users land on Home. */
export default function Index() {
  const onboarded = usePreferences((s) => s.onboardingComplete);
  return <Redirect href={onboarded ? '/home' : '/welcome'} />;
}
