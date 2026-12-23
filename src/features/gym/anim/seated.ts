/**
 * The seated body: the same figure, with the skin of the seat carried more by the pelvis.
 *
 * With the figure's ordinary skin weights, the buttocks and the seat side of the upper thighs
 * follow the thigh bones. When the hips bend a long way (sitting on a saddle), they swing
 * forward and up under the thighs, so there is nothing left behind and below the hip joints to
 * sit on. A person's buttocks stay behind and under the hips when they sit. Here part of the
 * thigh's weight on those vertices moves to the pelvis, most on the buttocks and the inner
 * thighs by the crotch and fading out down the back and inside of the thigh.
 *
 * Only clips that ask for it (`body: 'seated'`) use this. Standing poses look the same either way,
 * because the weights only matter once a bone turns.
 */
import type { HumanModel } from '../human/humanData';

/** How much thigh weight moves to the pelvis, at most, on the buttocks and by the crotch. */
export const SEAT_SHIFT = { buttock: 0.85, inner: 0.6 };

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const cache = new WeakMap<HumanModel, HumanModel>();

export function seatedBody(model: HumanModel): HumanModel {
  const hit = cache.get(model);
  if (hit) return hit;
  const hips = model.bones.findIndex((b) => b.name === 'hips');
  const thighs = new Set(model.bones.map((b, i) => (b.name.startsWith('thigh.') ? i : -1)).filter((i) => i >= 0));
  const hip = model.landmarks['hip.L'];
  const P = model.positions;
  const skinIndex = model.skinIndex.slice(), skinWeight = model.skinWeight.slice();
  for (let v = 0; v < model.vertices; v++) {
    const ax = Math.abs(P[v * 3]), dy = P[v * 3 + 1] - hip[1], z = P[v * 3 + 2] - hip[2];
    // Buttocks: behind the hip joints, from the top of the buttock down past the fold.
    const buttock = SEAT_SHIFT.buttock * smooth(0.2, -0.7, z) * smooth(-2.4, -0.9, dy) * smooth(1.2, 0.6, dy);
    // Inner thighs by the crotch.
    const inner = SEAT_SHIFT.inner * smooth(0.9, 0.35, ax) * smooth(-1.9, -0.7, dy) * smooth(0.2, -0.3, dy);
    const k = Math.min(0.95, Math.max(buttock, inner));
    if (k <= 0) continue;
    let moved = 0;
    for (let j = 0; j < 4; j++) {
      if (!thighs.has(skinIndex[v * 4 + j])) continue;
      const take = Math.round(skinWeight[v * 4 + j] * k);
      skinWeight[v * 4 + j] -= take;
      moved += take;
    }
    if (!moved) continue;
    // Onto the pelvis: its own slot if it has one, else the lightest slot.
    let slot = -1;
    for (let j = 0; j < 4; j++) if (skinIndex[v * 4 + j] === hips && skinWeight[v * 4 + j] > 0) slot = j;
    if (slot < 0) {
      slot = 0;
      for (let j = 1; j < 4; j++) if (skinWeight[v * 4 + j] < skinWeight[v * 4 + slot]) slot = j;
      // A displaced influence goes to the pelvis too (the slot was the lightest).
      moved += skinWeight[v * 4 + slot];
      skinWeight[v * 4 + slot] = 0;
      skinIndex[v * 4 + slot] = hips;
    }
    skinWeight[v * 4 + slot] += moved;
  }
  const out: HumanModel = { ...model, skinIndex, skinWeight };
  BASE.set(out, model);
  cache.set(model, out);
  return out;
}

/** The figure a body variant was made from (the variant itself carries the same rig). */
const BASE = new WeakMap<HumanModel, HumanModel>();
export const baseOf = (m: HumanModel): HumanModel => BASE.get(m) ?? m;

/**
 * Where the skin must go: for each vertex that must move, the pose to measure it in and the
 * world-space push (m) there. `ws[k]` holds pose k's world positions of the vertices in `near`,
 * in the same order.
 */
export type Contact = (ws: Float32Array[], near: Uint32Array, round: number, rounds: number) => Map<number, { pose: number; push: [number, number, number] }>;

/**
 * Soft contact: the figure with its skin pressed against something it sits or leans on.
 *
 * Over all the poses (bone matrices), `contact` says how far each vertex must move (world m) to
 * rest on the surface instead of passing into it, or to settle onto it from just above, and in
 * which pose. The pushes are carried back to the rest shape through each vertex's own skinning
 * in that pose, then spread smoothly over the skin round them so the flesh looks pressed, not cut. Run a
 * few times, as each round can leave a little behind (the round is passed on, so a contact can
 * end with rounds that only push skin out). Only for poses where the part that touches
 * hardly moves (a seat under a still pelvis): a rest-shape change can't follow a moving contact.
 */
export function pressedBody(model: HumanModel, poses: Float32Array[], near: Uint32Array, contact: Contact, rounds = 5): HumanModel {
  const base = baseOf(model);
  let positions = model.positions.slice();
  const W = model.skinWeight, I = model.skinIndex;
  // Neighbours along the mesh's edges.
  const nbr: number[][] = Array.from({ length: model.vertices }, () => []);
  for (let t = 0; t < model.index.length; t += 3) {
    const a = model.index[t], b = model.index[t + 1], c = model.index[t + 2];
    nbr[a].push(b, c); nbr[b].push(a, c); nbr[c].push(a, b);
  }
  const blend = (m: Float32Array, v: number) => {
    const A = new Array(9).fill(0);
    for (let j = 0; j < 4; j++) {
      const w = W[v * 4 + j] / 255;
      if (!w) continue;
      const e = I[v * 4 + j] * 16;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) A[r * 3 + c] += w * m[e + c * 4 + r];
    }
    return A;
  };
  const solve3 = (A: number[], d: [number, number, number]): [number, number, number] => {
    const [a, b, c, e, f, g, h, i, k] = A;
    const det = a * (f * k - g * i) - b * (e * k - g * h) + c * (e * i - f * h);
    const inv = [f * k - g * i, c * i - b * k, b * g - c * f, g * h - e * k, a * k - c * h, c * e - a * g, e * i - f * h, b * h - a * i, a * f - b * e].map((x) => x / det);
    return [inv[0] * d[0] + inv[1] * d[1] + inv[2] * d[2], inv[3] * d[0] + inv[4] * d[1] + inv[5] * d[2], inv[6] * d[0] + inv[7] * d[1] + inv[8] * d[2]];
  };
  const skin = (m: Float32Array) => {
    const out = new Float32Array(near.length * 3);
    for (let n = 0; n < near.length; n++) {
      const v = near[n], x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
      for (let j = 0; j < 4; j++) {
        const w = W[v * 4 + j] / 255;
        if (!w) continue;
        const e = I[v * 4 + j] * 16;
        out[n * 3] += w * (m[e] * x + m[e + 4] * y + m[e + 8] * z + m[e + 12]);
        out[n * 3 + 1] += w * (m[e + 1] * x + m[e + 5] * y + m[e + 9] * z + m[e + 13]);
        out[n * 3 + 2] += w * (m[e + 2] * x + m[e + 6] * y + m[e + 10] * z + m[e + 14]);
      }
    }
    return out;
  };
  for (let round = 0; round < rounds; round++) {
    // The rest-shape push each vertex needs.
    const need = new Map<number, [number, number, number]>();
    for (const [v, { pose, push }] of contact(poses.map(skin), near, round, rounds)) need.set(v, solve3(blend(poses[pose], v), push));
    if (!need.size) break;
    // Spread it over the skin round about: the pushed vertices hold their push, the rest relax.
    const D = new Map<number, [number, number, number]>(need);
    let ring = new Set(need.keys());
    const area = new Set(ring);
    for (let r = 0; r < 6; r++) {
      const next = new Set<number>();
      for (const v of ring) for (const u of nbr[v]) if (!area.has(u)) { area.add(u); next.add(u); }
      ring = next;
    }
    for (let it = 0; it < 12; it++) {
      for (const v of area) {
        if (need.has(v)) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const u of nbr[v]) { const d = D.get(u); if (d) { sx += d[0]; sy += d[1]; sz += d[2]; } n++; }
        if (n) D.set(v, [(sx / n) * 0.92, (sy / n) * 0.92, (sz / n) * 0.92]);
      }
    }
    positions = positions.slice();
    for (const [v, d] of D) { positions[v * 3] += d[0]; positions[v * 3 + 1] += d[1]; positions[v * 3 + 2] += d[2]; }
  }
  // Normals again where the shape changed.
  const normals = model.normals.slice();
  const changed = new Set<number>();
  for (let v = 0; v < model.vertices; v++) if (positions[v * 3] !== model.positions[v * 3] || positions[v * 3 + 1] !== model.positions[v * 3 + 1] || positions[v * 3 + 2] !== model.positions[v * 3 + 2]) changed.add(v);
  if (changed.size) {
    const acc = new Float32Array(model.vertices * 3);
    for (let t = 0; t < model.index.length; t += 3) {
      const a = model.index[t], b = model.index[t + 1], c = model.index[t + 2];
      if (!changed.has(a) && !changed.has(b) && !changed.has(c)) continue;
      const ux = positions[b * 3] - positions[a * 3], uy = positions[b * 3 + 1] - positions[a * 3 + 1], uz = positions[b * 3 + 2] - positions[a * 3 + 2];
      const vx = positions[c * 3] - positions[a * 3], vy = positions[c * 3 + 1] - positions[a * 3 + 1], vz = positions[c * 3 + 2] - positions[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) { acc[v * 3] += nx; acc[v * 3 + 1] += ny; acc[v * 3 + 2] += nz; }
    }
    for (const v of changed) {
      const l = Math.hypot(acc[v * 3], acc[v * 3 + 1], acc[v * 3 + 2]);
      if (l > 0) for (let k = 0; k < 3; k++) normals[v * 3 + k] = acc[v * 3 + k] / l;
    }
  }
  const out: HumanModel = { ...model, positions, normals };
  BASE.set(out, base);
  return out;
}

/** The figure a clip is shown and checked on: its own body variant if it has one. */
export function modelFor(model: HumanModel, clip: { bodyFor?: (m: HumanModel) => HumanModel }): HumanModel {
  return clip.bodyFor ? clip.bodyFor(model) : model;
}
