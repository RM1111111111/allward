/**
 * Shapes for the ALLWARD muscle map, drawn by ALLWARD.
 *
 * Each figure is drawn around a centre line x = 0, from y = 0 (top of head) to y = 216 (feet).
 * Most shapes describe the figure's right half and are mirrored. A path is a list of SVG
 * commands (M, L, C, Q, Z) followed by x,y pairs. Pure data, no React, so it is easy to test.
 */
import type { Muscle } from './guides';

export type View = 'front' | 'back';
type Tokens = (string | number)[];

export type BodyShape = {
  /** Muscles this shape shows. Empty = neutral body part (head, hands, knees, feet). */
  muscles: Muscle[];
  d: Tokens;
  /** Draw on both sides (default). `false` means the path already spans the whole width. */
  mirror?: boolean;
};

/** Thin grooves that suggest muscle heads, e.g. the line between two parts of the quads. */
export type DetailLine = { d: Tokens; mirror?: boolean };

const box = (x: number, y: number, w: number, h: number, r: number): Tokens => [
  'M', x + r, y, 'L', x + w - r, y, 'Q', x + w, y, x + w, y + r, 'L', x + w, y + h - r, 'Q', x + w, y + h, x + w - r, y + h,
  'L', x + r, y + h, 'Q', x, y + h, x, y + h - r, 'L', x, y + r, 'Q', x, y, x + r, y, 'Z',
];

const HEAD: BodyShape = { muscles: [], mirror: false, d: ['M', 0, 2.5, 'C', 6.6, 2.5, 10, 7.6, 10, 14.6, 'C', 10, 21.8, 6.4, 28, 0, 28, 'C', -6.4, 28, -10, 21.8, -10, 14.6, 'C', -10, 7.6, -6.6, 2.5, 0, 2.5, 'Z'] };
const NECK: BodyShape = { muscles: [], mirror: false, d: ['M', -5.6, 25, 'L', 5.6, 25, 'L', 6.8, 37, 'L', -6.8, 37, 'Z'] };
const SIDE_DELT: Tokens = ['M', 28.6, 41.4, 'C', 33.6, 42, 37.2, 47, 36.8, 54, 'C', 36.4, 58.6, 33.6, 62, 28.8, 63.6, 'C', 30, 56, 30, 48, 28.6, 41.4, 'Z'];
const FOREARM: Tokens = ['M', 30, 93.6, 'C', 33.6, 91.6, 38.6, 92, 40.2, 95.6, 'C', 42.8, 103, 43, 112, 41.4, 121.6, 'L', 37.2, 122.6, 'C', 34.6, 114, 31.6, 104.6, 30, 93.6, 'Z'];
const HAND: Tokens = ['M', 37, 124.6, 'C', 40.2, 123.6, 42.6, 124.6, 43.2, 127.6, 'C', 43.8, 132, 43.2, 137, 40.6, 139.6, 'C', 38.6, 140.6, 36.6, 139, 36.2, 136, 'C', 35.8, 132, 36, 128, 37, 124.6, 'Z'];
const UPPER_ARM: Tokens = ['M', 27.6, 66, 'C', 30.8, 63.6, 36, 64.2, 37.8, 68.4, 'C', 40, 76, 39.6, 84, 37.6, 89.8, 'C', 34.4, 92, 30.4, 91.4, 28.8, 88.2, 'C', 26.8, 81, 26.4, 73, 27.6, 66, 'Z'];

export const FRONT_SHAPES: BodyShape[] = [
  HEAD,
  NECK,
  { muscles: ['traps'], d: ['M', 6.2, 30, 'C', 9.4, 35, 15.4, 38, 23.4, 40, 'L', 21.4, 42.6, 'C', 15.4, 42.2, 10.4, 41.2, 6.6, 39.2, 'Z'] },
  { muscles: ['frontDelts'], d: ['M', 19.6, 43.6, 'C', 22, 41.6, 25, 41, 27.6, 41.3, 'C', 28.8, 48, 28.8, 55, 27.6, 62, 'C', 25.6, 56, 23, 50, 19.6, 43.6, 'Z'] },
  { muscles: ['sideDelts'], d: SIDE_DELT },
  { muscles: ['chest'], d: ['M', 1, 44.6, 'C', 7, 43, 14, 43, 18.6, 44.6, 'C', 22.6, 49, 25.6, 54.6, 26.6, 59.6, 'C', 22, 65.6, 14.6, 69, 7, 69, 'C', 3.6, 69, 1.6, 67.6, 1, 65, 'Z'] },
  { muscles: ['biceps'], d: UPPER_ARM },
  { muscles: ['forearms'], d: FOREARM },
  { muscles: [], d: HAND },
  { muscles: ['abs'], d: box(1.2, 71.4, 9, 8.4, 2.4) },
  { muscles: ['abs'], d: box(1.2, 81.2, 9, 8.4, 2.4) },
  { muscles: ['abs'], d: box(1.2, 91, 9, 8.4, 2.4) },
  { muscles: ['abs'], d: ['M', 1.2, 101, 'L', 10.2, 101, 'C', 10.2, 108.4, 7.6, 115, 1.2, 119.4, 'Z'] },
  { muscles: ['obliques'], d: ['M', 11.2, 70, 'C', 15.6, 68.6, 20, 67, 23.6, 64.6, 'C', 24, 75, 22.6, 88, 21.2, 99, 'C', 19.6, 104, 16, 108, 11.6, 110, 'C', 11.8, 97, 11.6, 83, 11.2, 70, 'Z'] },
  { muscles: ['hipFlexors'], d: ['M', 11.6, 112.4, 'C', 15.6, 110.8, 20, 108.4, 22.6, 106.8, 'C', 22.2, 112, 19.2, 118, 14.6, 123, 'C', 12.8, 120, 12, 116, 11.6, 112.4, 'Z'] },
  { muscles: ['adductors'], d: ['M', 2, 125, 'C', 5, 121, 9.6, 120.2, 12.4, 123.6, 'C', 11, 133, 10, 142, 9.6, 149, 'C', 6, 143, 3.2, 134, 2, 125, 'Z'] },
  { muscles: ['quads'], d: ['M', 13.6, 126, 'C', 17.6, 117.6, 23.4, 111.8, 26.4, 112.6, 'C', 29.2, 124, 29, 142, 25.2, 158.4, 'C', 22.6, 162.4, 17.6, 163, 14.4, 160.4, 'C', 11, 150, 10.8, 136, 13.6, 126, 'Z'] },
  { muscles: [], d: ['M', 14.4, 162.6, 'C', 17.6, 164.8, 22.4, 164.8, 24.8, 161.8, 'C', 25.6, 165, 25, 168.4, 23, 170, 'C', 19.6, 171, 16, 170.4, 14.4, 168.4, 'C', 13.6, 166.4, 13.6, 164.2, 14.4, 162.6, 'Z'] },
  { muscles: ['calves'], d: ['M', 12.4, 172.8, 'C', 15.6, 171, 21.8, 171.2, 24.4, 173.2, 'C', 26.8, 180, 25.8, 192, 22.2, 203, 'L', 16.8, 204, 'C', 13.4, 195, 11.2, 183, 12.4, 172.8, 'Z'] },
  { muscles: [], d: ['M', 16.6, 206, 'L', 21.8, 205.4, 'C', 23, 208, 24.6, 211, 24.8, 213.4, 'C', 24.8, 215, 23.6, 215.6, 22, 215.6, 'L', 16, 215.6, 'C', 15, 215.6, 14.6, 214.8, 14.8, 213.6, 'C', 15.2, 211, 15.8, 208.4, 16.6, 206, 'Z'] },
];

export const FRONT_DETAILS: DetailLine[] = [
  { d: ['M', 18.6, 122, 'C', 20.2, 134, 20.4, 146, 18.8, 157] },
  { d: ['M', 12.6, 146, 'C', 14.6, 148, 16, 152, 16.4, 158.4] },
  { d: ['M', 33, 70, 'C', 33.6, 77, 33.4, 84, 32.6, 89] },
  { d: ['M', 18.6, 175, 'C', 19.4, 183, 19.2, 192, 18.8, 202] },
];

export const BACK_SHAPES: BodyShape[] = [
  HEAD,
  NECK,
  { muscles: ['traps'], d: ['M', 0.8, 28.4, 'C', 4, 30, 6, 33, 8, 36, 'C', 13, 38.6, 19, 40, 24.6, 41.6, 'C', 18, 44.6, 12.6, 48, 8.6, 54, 'C', 6, 58.6, 3.6, 63, 0.8, 68, 'Z'] },
  { muscles: ['rearDelts'], d: ['M', 19.6, 45, 'C', 22.6, 42.6, 25.4, 42, 28, 42.2, 'C', 29.2, 49, 29, 56, 27.8, 62.6, 'C', 25, 57, 22.6, 51, 19.6, 45, 'Z'] },
  { muscles: ['sideDelts'], d: SIDE_DELT },
  { muscles: ['upperBack'], d: ['M', 9, 55.6, 'C', 12.6, 50.4, 17.6, 46.8, 21, 46.8, 'C', 24.6, 51.6, 26.4, 57, 26.6, 62.8, 'C', 20, 65.6, 12, 67.6, 3.6, 68.6, 'C', 5, 63.6, 6.8, 59.2, 9, 55.6, 'Z'] },
  { muscles: ['lats'], d: ['M', 5, 71.2, 'C', 12, 70.2, 19.6, 68, 26.4, 65.4, 'C', 27, 75, 25, 86, 21.6, 96, 'C', 18, 99.6, 13.6, 101.6, 9.4, 101.6, 'C', 7.8, 91, 6.4, 81, 5, 71.2, 'Z'] },
  { muscles: ['lowerBack'], d: ['M', 0.8, 71.2, 'L', 3.4, 71.2, 'C', 5.2, 81, 6.8, 91.6, 8.2, 102, 'C', 8.6, 104.6, 8.2, 106.6, 7.2, 107.6, 'L', 0.8, 108.6, 'Z'] },
  { muscles: ['obliques'], d: ['M', 10.8, 104, 'C', 15, 103.4, 19.4, 101, 22.2, 98.4, 'C', 22.8, 102.4, 22.8, 106, 22.2, 109, 'C', 18.4, 108.4, 14, 108.4, 9.8, 109.2, 'Z'] },
  { muscles: ['triceps'], d: UPPER_ARM },
  { muscles: ['forearms'], d: FOREARM },
  { muscles: [], d: HAND },
  { muscles: ['glutes'], d: ['M', 1.2, 112.6, 'C', 7, 110, 17.6, 109.6, 24, 112.6, 'C', 27.6, 120, 27, 129.4, 21.6, 134.4, 'C', 15, 138, 6.6, 137.4, 2.6, 133.8, 'C', 1.4, 127, 1.2, 120, 1.2, 112.6, 'Z'] },
  { muscles: ['hamstrings'], d: ['M', 3.4, 139.6, 'C', 9.4, 137.8, 19, 137.8, 25.4, 139.6, 'C', 26.8, 148, 25.4, 155.4, 22, 161, 'C', 18.6, 163.4, 13.6, 163.4, 11.4, 161, 'C', 7.4, 154.4, 4.4, 147, 3.4, 139.6, 'Z'] },
  { muscles: [], d: ['M', 11.8, 165, 'C', 15.6, 166.4, 20.6, 166.4, 23.8, 164.6, 'C', 24.4, 167, 24, 169, 23, 170, 'L', 12.4, 170, 'C', 11.8, 168.4, 11.6, 166.4, 11.8, 165, 'Z'] },
  { muscles: ['calves'], d: ['M', 11.8, 172.6, 'C', 15.4, 171, 21.6, 171, 24.4, 172.8, 'C', 27, 179, 26.2, 188.4, 21.8, 196, 'C', 19.8, 198, 16.4, 198, 14.4, 196, 'C', 10.8, 188.4, 10.2, 179, 11.8, 172.6, 'Z'] },
  { muscles: [], d: ['M', 15.4, 199, 'L', 20.6, 199, 'C', 20.8, 201.4, 20.8, 203.6, 20.4, 205.4, 'L', 16, 205.4, 'C', 15.6, 203.2, 15.4, 201.2, 15.4, 199, 'Z'] },
  { muscles: [], d: ['M', 15.4, 207, 'L', 21, 207, 'C', 22.6, 209.6, 23.6, 212, 23.4, 214, 'C', 23.2, 215.2, 22.2, 215.6, 21, 215.6, 'L', 15.8, 215.6, 'C', 14.6, 215.6, 13.8, 215, 13.8, 213.8, 'C', 14, 211.4, 14.6, 209, 15.4, 207, 'Z'] },
];

export const BACK_DETAILS: DetailLine[] = [
  { d: ['M', 14.8, 141.6, 'C', 15.8, 148, 15.8, 154, 14.8, 160] },
  { d: ['M', 18.2, 173.6, 'C', 18.6, 181, 18.6, 188.4, 18.2, 195.6] },
  { d: ['M', 33, 70, 'C', 33.6, 77, 33.4, 84, 32.6, 89] },
];

/** Turn tokens into an SVG path, centred on `cx`, mirrored when `side` is -1. */
export function toPath(d: Tokens, cx: number, side: 1 | -1 = 1): string {
  let isX = true;
  return d
    .map((t) => {
      if (typeof t === 'string') { isX = true; return t; }
      const v = isX ? cx + side * t : t;
      isX = !isX;
      return Number(v.toFixed(2));
    })
    .join(' ');
}

/** Every path for one figure, with the muscles each one shows. */
export function figurePaths(view: View, cx: number): { muscles: Muscle[]; d: string }[] {
  const shapes = view === 'front' ? FRONT_SHAPES : BACK_SHAPES;
  return shapes.flatMap((s) =>
    s.mirror === false ? [{ muscles: s.muscles, d: toPath(s.d, cx) }] : [{ muscles: s.muscles, d: toPath(s.d, cx, -1) }, { muscles: s.muscles, d: toPath(s.d, cx, 1) }],
  );
}

export function detailPaths(view: View, cx: number): string[] {
  const lines = view === 'front' ? FRONT_DETAILS : BACK_DETAILS;
  return lines.flatMap((l) => (l.mirror === false ? [toPath(l.d, cx)] : [toPath(l.d, cx, -1), toPath(l.d, cx, 1)]));
}

/** Muscles the map can show (everything except the heart). */
export function drawnMuscles(): Set<Muscle> {
  return new Set([...FRONT_SHAPES, ...BACK_SHAPES].flatMap((s) => s.muscles));
}

export const FIGURE_HALF_WIDTH = 44;
export const FIGURE_HEIGHT = 218;

/** The part of one figure a small thumbnail shows: which side, and a vertical window in figure units. */
export type ThumbnailFrame = { view: View; y: number; height: number };

const MIN_FRAME = 96;

/** Top and bottom of a shape (every second number in the tokens is a y value). */
function shapeYRange(d: Tokens): [number, number] {
  let isX = true;
  let lo = Infinity;
  let hi = -Infinity;
  for (const t of d) {
    if (typeof t === 'string') { isX = true; continue; }
    if (!isX) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
    isX = !isX;
  }
  return [lo, hi];
}

/**
 * Choose what a small exercise thumbnail should show: the side of the body
 * (front or back) where the exercise's muscles are, zoomed in on them.
 * Returns null when none of the muscles is drawn (e.g. cardio → heart & lungs).
 */
export function thumbnailFrame(primary: Muscle[], secondary: Muscle[] = []): ThumbnailFrame | null {
  const score = (shapes: BodyShape[]) => {
    const has = (m: Muscle) => shapes.some((s) => s.muscles.includes(m));
    return primary.filter(has).length * 2 + secondary.filter(has).length;
  };
  const front = score(FRONT_SHAPES);
  const back = score(BACK_SHAPES);
  if (front === 0 && back === 0) return null;
  const view: View = back > front ? 'back' : 'front';
  const shapes = view === 'front' ? FRONT_SHAPES : BACK_SHAPES;
  // Frame the main muscles; fall back to the "also worked" ones if none of the main ones is on this side.
  const pick = (ms: Muscle[]) => shapes.filter((s) => s.muscles.some((m) => ms.includes(m)));
  const focus = pick(primary).length ? pick(primary) : pick(secondary);
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of focus) {
    const [a, b] = shapeYRange(s.d);
    lo = Math.min(lo, a);
    hi = Math.max(hi, b);
  }
  const height = Math.min(FIGURE_HEIGHT, Math.max(MIN_FRAME, hi - lo + 28));
  const centre = (lo + hi) / 2;
  const y = Math.min(FIGURE_HEIGHT - height, Math.max(0, centre - height / 2));
  return { view, y: Math.round(y * 10) / 10, height: Math.round(height * 10) / 10 };
}
