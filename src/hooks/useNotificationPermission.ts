import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getPermission, requestPermission, type PermissionState } from '@/services/notifier';
import { syncReminders } from '@/services/reminders';

/** The phone's notification permission for ALLWARD, refreshed when the app comes back to the front. */
export function useNotificationPermission() {
  const [state, setState] = useState<PermissionState | null>(null);
  const refresh = useCallback(() => { getPermission().then(setState).catch(() => setState('unsupported')); }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);
  const request = useCallback(async () => {
    const next = await requestPermission();
    setState(next);
    if (next === 'granted') await syncReminders(true);
    return next;
  }, []);
  return { state, request, refresh };
}
