import { contrastRatio, ensureContrast, normalizeHex, readableOn } from '@/theme/color';
import { buildTheme, resolveScheme } from '@/theme/theme';

describe('colour + theme', () => {
  it('normalises hex input', () => {
    expect(normalizeHex('39f58b')).toBe('#39F58B');
    expect(normalizeHex('#abc')).toBe('#AABBCC');
    expect(normalizeHex('zzz')).toBeNull();
    expect(normalizeHex('#12345')).toBeNull();
  });
  it('chooses readable foregrounds', () => {
    expect(readableOn('#39F58B')).toBe('#090B0A'); // bright green → dark text
    expect(readableOn('#1E3A8A')).toBe('#FFFFFF'); // navy → white text
  });
  it('adjusts accent text to meet contrast on light backgrounds', () => {
    const adjusted = ensureContrast('#39F58B', '#F6F7F6', 3);
    expect(contrastRatio(adjusted, '#F6F7F6')).toBeGreaterThanOrEqual(3);
  });
  it('builds themes where every accent has readable onAccent text (≥4.5:1)', () => {
    for (const accent of ['#39F58B', '#4DA3FF', '#A78BFA', '#FFB547', '#FF6B6B', '#111111', '#FFFFFF', '#777777']) {
      for (const scheme of ['dark', 'light'] as const) {
        const t = buildTheme(scheme, accent);
        expect(contrastRatio(t.colors.onAccent, t.colors.accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.colors.accentText, t.colors.background)).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('changing accent from green to blue changes all accent tokens', () => {
    const g = buildTheme('dark', '#39F58B');
    const b = buildTheme('dark', '#4DA3FF');
    expect(b.colors.accent).toBe('#4DA3FF');
    expect(b.colors.accentSoft).not.toBe(g.colors.accentSoft);
  });
  it('falls back to brand green for an invalid accent', () => {
    expect(buildTheme('dark', 'nope').colors.accent).toBe('#39F58B');
  });
  it('resolves system appearance', () => {
    expect(resolveScheme('system', 'light')).toBe('light');
    expect(resolveScheme('system', null)).toBe('dark');
    expect(resolveScheme('light', 'dark')).toBe('light');
  });
});
