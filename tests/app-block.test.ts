import {
  ALWAYS_ALLOWED, blockUntil, canBlock, chooseSuggested, chosenLabel, matchesSearch, nextBlockStep, pickerSections, pruneChosen, toggleChosen,
  type PickableApp,
} from '@/features/focus/appBlock';

const app = (id: string, name: string): PickableApp => ({ id, name, icon: null });
const PHONE: PickableApp[] = [
  app('com.whatsapp', 'WhatsApp'),
  app('com.zhiliaoapp.musically', 'TikTok'),
  app('com.android.chrome', 'Chrome'),
  app('com.instagram.android', 'Instagram'),
  app('com.android.settings', 'Settings'),
  app('app.allward.mobile', 'ALLWARD'),
  app('com.google.android.calculator', 'Calculator'),
  app('com.instagram.android', 'Instagram'), // a second launcher entry for the same app
];
const OWN = 'app.allward.mobile';

describe('app blocking: choosing apps', () => {
  it('calls, Settings and ALLWARD itself can never be blocked', () => {
    expect(canBlock('com.android.settings', OWN)).toBe(false);
    expect(canBlock('com.google.android.dialer', OWN)).toBe(false);
    expect(canBlock(OWN, OWN)).toBe(false);
    expect(canBlock('com.instagram.android', OWN)).toBe(true);
    expect(ALWAYS_ALLOWED.has('com.android.phone')).toBe(true);
  });

  it('lists often-distracting apps first, in suggestion order, then the rest by name, once each', () => {
    const { suggested, others } = pickerSections(PHONE, '', OWN);
    expect(suggested.map((a) => a.name)).toEqual(['Instagram', 'TikTok']);
    expect(others.map((a) => a.name)).toEqual(['Calculator', 'Chrome', 'WhatsApp']);
  });

  it('search matches any part of the name, ignoring case and accents', () => {
    expect(matchesSearch(app('x', 'Café Racer'), 'cafe')).toBe(true);
    expect(matchesSearch(app('x', 'Instagram'), 'GRAM')).toBe(true);
    expect(matchesSearch(app('x', 'Instagram'), 'tok')).toBe(false);
    const { suggested, others } = pickerSections(PHONE, 'ch', OWN);
    expect([...suggested, ...others].map((a) => a.name)).toEqual(['Chrome']);
  });

  it('toggling adds or removes one app; the rest of the choice is kept', () => {
    let chosen = toggleChosen([], 'com.instagram.android', true);
    chosen = toggleChosen(chosen, 'com.zhiliaoapp.musically', true);
    chosen = toggleChosen(chosen, 'com.instagram.android', true); // no duplicates
    expect(chosen).toEqual(['com.zhiliaoapp.musically', 'com.instagram.android']);
    expect(toggleChosen(chosen, 'com.instagram.android', false)).toEqual(['com.zhiliaoapp.musically']);
  });

  it('“Block all” adds every installed suggestion and keeps what was already chosen', () => {
    expect(chooseSuggested(['com.whatsapp'], PHONE, OWN)).toEqual(['com.whatsapp', 'com.instagram.android', 'com.zhiliaoapp.musically']);
  });

  it('an uninstalled app (or one that can’t be blocked) drops out of the choice', () => {
    expect(pruneChosen(['com.instagram.android', 'com.snapchat.android', 'com.android.settings', 'com.instagram.android'], PHONE, OWN))
      .toEqual(['com.instagram.android']);
  });

  it('labels the count', () => {
    expect([0, 1, 4].map(chosenLabel)).toEqual(['None yet', '1 app', '4 apps']);
  });
});

describe('app blocking: setup and timing', () => {
  it('asks for Usage access, then Display over other apps, then apps', () => {
    expect(nextBlockStep(false, false, 0)).toBe('usage');
    expect(nextBlockStep(true, false, 3)).toBe('overlay');
    expect(nextBlockStep(true, true, 0)).toBe('apps');
    expect(nextBlockStep(true, true, 2)).toBe('ready');
  });

  it('a focus round blocks until it ends; a study timer until the safety time', () => {
    expect(blockUntil(1_000, 61_000, 3_600_000)).toBe(61_000);
    expect(blockUntil(1_000, null, 3_600_000)).toBe(3_601_000);
  });
});
