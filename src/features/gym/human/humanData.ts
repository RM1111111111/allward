/**
 * The human figure for the exercise demonstrations, unpacked from the generated
 * `humanModel.ts` (see scripts/human/build_human.py). Unpacked once, on first use.
 *
 * Body, skeleton and skin weights come from the MakeHuman project's assets,
 * released under CC0 1.0 (public domain).
 */
import type { Muscle } from '../guides';
import { HUMAN_DATA, HUMAN_META } from './humanModel';

export type V3 = [number, number, number];

export interface HumanBone { name: string; parent: number; pivot: V3 }

export interface HumanModel {
  vertices: number;
  bones: HumanBone[];
  /** Rest positions of named points (joints, grip, sole), in model units. */
  landmarks: Record<string, V3>;
  positions: Float32Array;
  normals: Float32Array;
  index: Uint16Array;
  skinIndex: Uint8Array;
  /** Four weights per vertex, 0–255, summing to 255. */
  skinWeight: Uint8Array;
  /** Soft shading in the creases between muscles, 0–255 (255 = none). */
  ao: Uint8Array;
  /** How much of each vertex is shorts, 0–255 (the edge sits at 128). */
  shorts: Uint8Array;
  /** Per muscle: the vertices it touches and how strongly (the edge sits at 128). */
  muscles: Partial<Record<Muscle, { index: Uint16Array; value: Uint8Array }>>;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes, without relying on `atob` (not on every runtime). */
export function decodeBase64(s: string): Uint8Array {
  const lookup = new Uint8Array(128);
  for (let i = 0; i < B64.length; i++) lookup[B64.charCodeAt(i)] = i;
  let n = s.length;
  while (n > 0 && s[n - 1] === '=') n--;
  const out = new Uint8Array((n * 3) >> 2);
  let o = 0;
  for (let i = 0; i < n; i += 4) {
    const a = lookup[s.charCodeAt(i)], b = lookup[s.charCodeAt(i + 1)];
    const c = i + 2 < n ? lookup[s.charCodeAt(i + 2)] : 0, d = i + 3 < n ? lookup[s.charCodeAt(i + 3)] : 0;
    const v = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = v >> 16;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

let cached: HumanModel | undefined;

export function humanModel(): HumanModel {
  if (cached) return cached;
  const bytes = decodeBase64(HUMAN_DATA);
  const buf = bytes.buffer as ArrayBuffer;
  const layout = HUMAN_META.layout as unknown as Record<string, [number, number]>;
  const view = <T>(name: string, Ctor: new (b: ArrayBuffer, o: number, n: number) => T): T => {
    const [offset, count] = layout[name];
    return new Ctor(buf, offset, count);
  };
  const posQ = view('pos', Int16Array);
  const positions = new Float32Array(posQ.length);
  for (let i = 0; i < posQ.length; i++) positions[i] = posQ[i] * HUMAN_META.posScale;
  const nrmQ = view('nrm', Int8Array);
  const normals = new Float32Array(nrmQ.length);
  for (let i = 0; i < nrmQ.length; i++) normals[i] = nrmQ[i] / 127;
  const muscles: HumanModel['muscles'] = {};
  for (const m of HUMAN_META.muscles as readonly string[]) {
    muscles[m as Muscle] = { index: view(`m.${m}.i`, Uint16Array), value: view(`m.${m}.v`, Uint8Array) };
  }
  cached = {
    vertices: HUMAN_META.vertices,
    bones: HUMAN_META.bones as unknown as HumanBone[],
    landmarks: HUMAN_META.landmarks as unknown as Record<string, V3>,
    positions,
    normals,
    index: view('idx', Uint16Array),
    skinIndex: view('skinIndex', Uint8Array),
    skinWeight: view('skinWeight', Uint8Array),
    ao: view('ao', Uint8Array),
    shorts: view('shorts', Uint8Array),
    muscles,
  };
  return cached;
}
