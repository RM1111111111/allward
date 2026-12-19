import { useMemo } from 'react';
import { useHealth, useSleep } from '@/state';
import { sleepLogsWithHealth } from '@/features/health/logic';
import type { SleepLog } from '@/features/sleep/types';

/**
 * The user's sleep logs plus nights read from Apple Health / Health Connect
 * for mornings they didn't log themselves. Their own entry always wins.
 */
export function useSleepLogs(): SleepLog[] {
  const logs = useSleep((s) => s.logs);
  const nights = useHealth((s) => s.nights);
  const from = useHealth((s) => s.dataFrom);
  return useMemo(() => sleepLogsWithHealth(logs, nights, from), [logs, nights, from]);
}
