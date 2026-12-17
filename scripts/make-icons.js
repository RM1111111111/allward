// Generates the ALLWARD app icon, Android adaptive icon layers, splash mark and
// favicon from one vector design. Run: node scripts/make-icons.js
// (uses the Playwright + Chromium that this dev environment provides).
const path = require('path');
const { chromium } = require('playwright');

const BG = '#090B0A';
const ACCENT = '#39F58B';
const out = (f) => path.join(__dirname, '..', 'assets', f);

// The mark: a bold geometric "A" (ALLWARD) drawn as a rising chevron (forward,
// upward) with a crossbar. Simple enough to read at 29px.
function mark({ size, scale, color = ACCENT, bg = null, glow = false }) {
  const c = size / 2;
  const R = (size * scale) / 2; // overall radius the mark may use
  const w = R * 0.27; // stroke width
  const top = c - R * 0.78, foot = c + R * 0.78, half = R * 0.74;
  const t = 0.62; // crossbar position along the legs (0 = apex, 1 = feet)
  const by = top + (foot - top) * t, bx = half * t;
  const ring = scale > 0
    ? `<path d="M ${c - half} ${foot} L ${c} ${top} L ${c + half} ${foot} M ${c - bx} ${by} L ${c + bx} ${by}" fill="none"
        stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs><radialGradient id="g" cx="50%" cy="38%" r="60%">
      <stop offset="0" stop-color="${ACCENT}" stop-opacity="0.22"/><stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient></defs>
    ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}
    ${glow ? `<rect width="${size}" height="${size}" fill="url(#g)"/>` : ''}
    ${ring}
  </svg>`;
}

const jobs = [
  // iOS/main icon: full-bleed, opaque (Apple rejects transparency).
  { file: 'icon.png', size: 1024, svg: mark({ size: 1024, scale: 0.56, bg: BG, glow: true }), opaque: true },
  // Android adaptive icon: background layer + foreground mark kept inside the 66% safe zone.
  { file: 'android-icon-background.png', size: 512, svg: mark({ size: 512, scale: 0, bg: BG, glow: true }), opaque: true },
  { file: 'android-icon-foreground.png', size: 512, svg: mark({ size: 512, scale: 0.4 }) },
  { file: 'android-icon-monochrome.png', size: 432, svg: mark({ size: 432, scale: 0.4, color: '#FFFFFF' }) },
  // Android status-bar notification icon: all white on transparent, 96×96.
  { file: 'notification-icon.png', size: 96, svg: mark({ size: 96, scale: 0.82, color: '#FFFFFF' }) },
  // Splash mark, shown small on the dark splash background.
  { file: 'splash-icon.png', size: 1024, svg: mark({ size: 1024, scale: 0.7 }) },
  { file: 'favicon.png', size: 48, svg: mark({ size: 48, scale: 0.78, bg: BG }), opaque: true },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const j of jobs) {
    await page.setViewportSize({ width: j.size, height: j.size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${j.svg}</body></html>`);
    await page.locator('svg').screenshot({ path: out(j.file), omitBackground: !j.opaque });
    console.log('wrote assets/' + j.file);
  }
  await browser.close();
})();
