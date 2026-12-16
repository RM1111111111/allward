import { create } from 'zustand';

/**
 * Who is signed in right now. Not persisted here: Supabase keeps the session
 * itself (see services/supabase.ts) and this store mirrors it for screens.
 */
export interface SessionState {
  status: 'unknown' | 'signedOut' | 'signedIn';
  userId: string | null;
  email: string | null;
  setSignedIn: (userId: string, email: string | null) => void;
  setSignedOut: () => void;
}

export const useSession = create<SessionState>()((set) => ({
  status: 'unknown',
  userId: null,
  email: null,
  setSignedIn: (userId, email) => set({ status: 'signedIn', userId, email }),
  setSignedOut: () => set({ status: 'signedOut', userId: null, email: null }),
}));
