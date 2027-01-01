import { lockMethod, shouldRelock, unlockErrorMessage } from '@/features/journal/lock';

const info = (over: Partial<{ hasHardware: boolean; enrolled: boolean; level: number; types: number[] }> = {}) =>
  ({ hasHardware: true, enrolled: true, level: 3, types: [2], ...over });

describe('journal lock', () => {
  it('names the phone’s own way of unlocking', () => {
    expect(lockMethod('ios', info())).toEqual({ canLock: true, name: 'Face ID' });
    expect(lockMethod('ios', info({ types: [1] }))).toEqual({ canLock: true, name: 'Touch ID' });
    expect(lockMethod('android', info({ types: [1] }))).toEqual({ canLock: true, name: 'your fingerprint' });
    expect(lockMethod('android', info({ types: [2] })).name).toBe('face unlock');
  });
  it('falls back to the passcode when there’s no Face ID or fingerprint set up', () => {
    expect(lockMethod('ios', info({ enrolled: false, level: 1 }))).toEqual({ canLock: true, name: 'your passcode' });
    expect(lockMethod('android', info({ hasHardware: false, level: 1, types: [] })).name).toBe('your PIN, pattern or password');
  });
  it('can’t lock without any screen lock, or in the browser', () => {
    const none = lockMethod('ios', info({ enrolled: false, level: 0 }));
    expect(none.canLock).toBe(false);
    expect(none.reason).toMatch(/passcode/);
    expect(lockMethod('android', info({ enrolled: false, level: 0 })).reason).toMatch(/screen lock/);
    expect(lockMethod('web', null)).toMatchObject({ canLock: false, reason: expect.stringMatching(/phone app/) });
    expect(lockMethod('ios', null).canLock).toBe(false);
  });
  it('says nothing when the person cancels, and explains real failures', () => {
    expect(unlockErrorMessage('user_cancel', 'Face ID')).toBeNull();
    expect(unlockErrorMessage('system_cancel', 'Face ID')).toBeNull();
    expect(unlockErrorMessage('lockout', 'Face ID')).toMatch(/^Face ID is locked/);
    expect(unlockErrorMessage('authentication_failed', 'your fingerprint')).toBe('Your fingerprint didn’t recognise you. Try again.');
    expect(unlockErrorMessage('passcode_not_set', 'Face ID')).toMatch(/no screen lock/);
    expect(unlockErrorMessage(undefined, 'Face ID')).toMatch(/Couldn’t unlock/);
  });
  it('locks again only when ALLWARD goes into the background (not during the Face ID prompt)', () => {
    expect(shouldRelock('background')).toBe(true);
    expect(shouldRelock('inactive')).toBe(false);
    expect(shouldRelock('active')).toBe(false);
  });
});
