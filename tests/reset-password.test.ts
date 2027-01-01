import { EXPIRED_LINK_MESSAGE, linkParams, normaliseResetCode, parseAuthLink, validateNewPassword, validateResetCode } from '@/features/account/resetLink';
import { friendlyError } from '@/features/account/errors';
// The same rule as the sign-up screen (services/auth validatePassword).
const validatePassword = (pw: string) => (pw.length < 8 ? 'Use at least 8 characters.' : null);

describe('reading the reset link', () => {
  it('reads the tokens Supabase puts after #', () => {
    expect(parseAuthLink('allward://reset-password#access_token=abc.def&expires_in=3600&refresh_token=r1&token_type=bearer&type=recovery'))
      .toEqual({ kind: 'tokens', accessToken: 'abc.def', refreshToken: 'r1' });
  });
  it('reads a PKCE code and a token hash', () => {
    expect(parseAuthLink('allward://reset-password?code=c0de')).toEqual({ kind: 'code', code: 'c0de' });
    expect(parseAuthLink('allward://reset-password?token_hash=h4sh&type=recovery')).toEqual({ kind: 'tokenHash', tokenHash: 'h4sh' });
  });
  it('explains an expired or used link', () => {
    const link = parseAuthLink('allward://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(link).toEqual({ kind: 'error', message: EXPIRED_LINK_MESSAGE });
    expect(parseAuthLink('allward://reset-password?error=server_error')).toMatchObject({ kind: 'error' });
  });
  it('ignores links that aren’t a password reset', () => {
    expect(parseAuthLink(null)).toEqual({ kind: 'none' });
    expect(parseAuthLink('allward://reset-password')).toEqual({ kind: 'none' });
    expect(parseAuthLink('allward://reset-password#access_token=a&refresh_token=b&type=signup')).toEqual({ kind: 'none' });
    expect(parseAuthLink('allward://reset-password#access_token=a')).toEqual({ kind: 'none' });
  });
  it('decodes values and survives bad encoding', () => {
    expect(linkParams('x://y?a=1%2B2&b=hello+there#c=%E0%A4%A')).toEqual({ a: '1+2', b: 'hello there' });
    expect(linkParams('x://y?a=1#a=2')).toEqual({ a: '2' });
  });
});

describe('the code and the new password', () => {
  it('keeps only digits, up to 10', () => {
    expect(normaliseResetCode(' 12 34-56 ')).toBe('123456');
    expect(normaliseResetCode('12345678901234')).toBe('1234567890');
    expect(validateResetCode('')).toBe('Enter the code from the email.');
    expect(validateResetCode('123')).toBe('The code is at least 6 digits.');
    expect(validateResetCode('123456')).toBeNull();
  });
  it('checks the password rules and that both match', () => {
    expect(validateNewPassword('short', 'short', validatePassword).password).toBe('Use at least 8 characters.');
    expect(validateNewPassword('goodpass1', 'goodpass2', validatePassword)).toEqual({ password: null, confirm: 'The two passwords don’t match.' });
    expect(validateNewPassword('goodpass1', 'goodpass1', validatePassword)).toEqual({ password: null, confirm: null });
  });
  it('has plain messages for reset errors', () => {
    expect(friendlyError({ code: 'same_password' })).toMatch(/current password/);
    expect(friendlyError({ message: 'Token has expired or is invalid' })).toMatch(/expired/);
    expect(friendlyError({ code: 'over_email_send_rate_limit' })).toMatch(/Too many emails/);
  });
});
