import { useEffect, useState } from 'react';
import { nowMinutes, todayKey } from '@/utilities/dates';

/** Today's date key and current minute, refreshed every 30 s so the app rolls over at midnight. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return { today: todayKey(now), minutes: nowMinutes(now), date: now };
}
