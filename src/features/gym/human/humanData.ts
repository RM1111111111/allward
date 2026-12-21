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
  addToes(cached);
  return cached;
}

/**
 * Splits each foot at the ball (the joints at the base of the toes): a `toes` bone, child of
 * the foot, takes the skin in front of that line, blended over a few centimetres. It follows
 * the foot unless a pose bends it, so a heel can rise while the toes stay flat (calf raise,
 * the back foot of a lunge).
 */
function addToes(m: HumanModel) {
  const L = m.landmarks;
  const bones = [...m.bones];
  const skinIndex = new Uint8Array(m.skinIndex), skinWeight = new Uint8Array(m.skinWeight);
  for (const sd of ['.L', '.R']) {
    const foot = bones.findIndex((b) => b.name === 'foot' + sd);
    if (foot < 0 || bones.some((b) => b.name === 'toes' + sd)) continue;
    const ball = L['toe' + sd], heel = L['heel' + sd], tip = L['toeTip' + sd];
    const toes = bones.length;
    bones.push({ name: 'toes' + sd, parent: foot, pivot: [ball[0], ball[1], ball[2]] });
    // Along the foot, level: heel to toe tip.
    let fx = tip[0] - heel[0], fz = tip[2] - heel[2];
    const fl = Math.hypot(fx, fz); fx /= fl; fz /= fl;
    const at = (x: number, z: number) => (x - ball[0]) * fx + (z - ball[2]) * fz;
    for (let v = 0; v < m.vertices; v++) {
      let slot = -1, free = -1;
      for (let k = 0; k < 4; k++) {
        const j = v * 4 + k;
        if (skinWeight[j] > 0 && skinIndex[j] === foot) slot = j;
        else if (skinWeight[j] === 0 && free < 0) free = j;
      }
      if (slot < 0) continue;
      // Blend from 0.15 dm behind the ball to 0.3 dm in front of it.
      const d = at(m.positions[v * 3], m.positions[v * 3 + 2]);
      const t = Math.min(1, Math.max(0, (d + 0.15) / 0.45));
      const b = t * t * (3 - 2 * t);
      if (b <= 0) continue;
      const w = skinWeight[slot], moved = Math.round(w * b);
      if (moved === w || free < 0) { if (b > 0.5) skinIndex[slot] = toes; continue; }
      skinWeight[slot] = w - moved;
      skinIndex[free] = toes;
      skinWeight[free] = moved;
    }
  }
  m.bones = bones;
  m.skinIndex = skinIndex;
  m.skinWeight = skinWeight;
}
