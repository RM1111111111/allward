/**
 * Verification for the 3D exercise demonstrations. A clip is marked verified in
 * the registry only if it passes every check here (and a visual review).
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { FOREARM_SHARE, GRIP_CURL, rigOf, skinVertices, solveBody, verticesOf, type Solved } from '../src/features/gym/anim/rig';
import { BAR, barPhase, benchPress, GRIP_HALF, PAD, PHASES, RACK } from '../src/features/gym/anim/clips/benchPress';
import { EXERCISE_ASSETS, NEXT_CLIPS, STATUS_LABEL, auditSummary, verifiedClip } from '../src/features/gym/anim/registry';
import { BUILT_IN_EXERCISES } from '../src/features/gym/logic';

const model = humanModel();
const R = rigOf(model);
const clip = benchPress.prepare(model);
const N = 120;
const frames = Array.from({ length: N }, (_, i) => {
  const t = i / N;
  const f = clip.sample(t);
  return { t, f, s: solveBody(model, f.body) };
});
const all = Uint32Array.from({ length: model.vertices }, (_, i) => i);
const bones = (names: string[]) => names.map((n) => R.bone[n]);
const handVerts = verticesOf(model, bones(['hand.L', 'fingers.L', 'fingerTips.L', 'fingerEnds.L', 'thumb.L', 'hand.R', 'fingers.R', 'fingerTips.R', 'fingerEnds.R', 'thumb.R']), 0.3);
const handSet = new Set(handVerts);
const footVerts = verticesOf(model, bones(['foot.L', 'foot.R']), 0.5);
const skinned = new Map<number, Float32Array>();
const skin = (i: number) => {
  if (!skinned.has(i)) skinned.set(i, skinVertices(model, frames[i].s.matrices, all));
  return skinned.get(i)!;
};
// Every 6th frame plus the key positions (lockout, mid-descent, touch, mid-press) get full mesh checks.
const meshFrames = [...new Set([...Array.from({ length: N / 6 }, (_, i) => i * 6), 0, Math.round(N * 0.35), Math.round(N * 0.6), Math.round(N * 0.8)])];
const surfaceDist = (w: Float32Array, v: number, bar: Vector3) => Math.hypot(w[v * 3 + 1] - bar.y, w[v * 3 + 2] - bar.z) - BAR.r;

describe('bench press clip: equipment interaction', () => {
  test('both hands stay on the bar every frame (within 1 mm), at the set grip width', () => {
    for (const { f, s } of frames) {
      [0, 1].forEach((i) => {
        expect(s.grips[i].distanceTo(f.body.arms[i].grip)).toBeLessThan(0.001);
      });
      expect(Math.abs(s.grips[0].x - s.grips[1].x - 2 * GRIP_HALF)).toBeLessThan(0.002);
    }
  });

  test('the bar stays level and square to the bench', () => {
    for (const { s } of frames) {
      expect(Math.abs(s.grips[0].y - s.grips[1].y)).toBeLessThan(0.001);
      expect(Math.abs(s.grips[0].z - s.grips[1].z)).toBeLessThan(0.001);
    }
  });

  test('fingers wrap the bar without passing into it', () => {
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let deepest = Infinity;
      for (const v of handVerts) {
        const x = Math.abs(w[v * 3]);
        if (x > BAR.collar) continue;
        deepest = Math.min(deepest, surfaceDist(w, v, bar));
      }
      expect(deepest).toBeGreaterThan(-0.002);
      // Something of the hand is actually touching the bar (not hovering near it).
      expect(deepest).toBeLessThan(0.003);
    }
  });

  test('the bar touches the lower chest at the bottom and never sinks into the body', () => {
    let touch = Infinity;
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let closest = Infinity;
      for (let v = 0; v < model.vertices; v++) {
        if (handSet.has(v) || Math.abs(w[v * 3]) > BAR.collar) continue;
        closest = Math.min(closest, surfaceDist(w, v, bar));
      }
      expect(closest).toBeGreaterThan(-0.004);
      if (barPhase(frames[i].t).p === 1) touch = Math.min(touch, closest);
    }
    expect(touch).toBeLessThan(0.004);
  });

  test('the bar clears the rack uprights, the hooks and the bench', () => {
    for (const { f } of frames) {
      const bar = f.props.bar!;
      // Uprights stand at the head end; the bar (and its plates) stay well in front of them.
      expect(bar.z - (RACK.z + 0.03 + 0.09)).toBeGreaterThan(0.1);
      // Plates stay above the floor and outside the pad.
      expect(bar.y - BAR.plateR).toBeGreaterThan(0.05);
      expect(BAR.collar).toBeGreaterThan(PAD.width / 2 + 0.1);
    }
  });
});

describe('bench press clip: body', () => {
  test('bones keep their real lengths (no stretching) and every joint stays connected', () => {
    const scale = new Vector3();
    for (const { s } of frames) {
      for (let b = 0; b < model.bones.length; b++) {
        new Matrix4().fromArray(s.matrices, b * 16).decompose(new Vector3(), new Quaternion(), scale);
        expect(Math.abs(scale.x - R.k)).toBeLessThan(1e-6);
        expect(Math.abs(scale.y - R.k)).toBeLessThan(1e-6);
        expect(Math.abs(scale.z - R.k)).toBeLessThan(1e-6);
        // Each bone's pivot lands where its parent carries it.
        const p = model.bones[b].parent;
        if (p >= 0) {
          const pv = new Vector3(...model.bones[b].pivot);
          const own = pv.clone().applyMatrix4(new Matrix4().fromArray(s.matrices, b * 16));
          const fromParent = pv.clone().applyMatrix4(new Matrix4().fromArray(s.matrices, p * 16));
          expect(own.distanceTo(fromParent)).toBeLessThan(1e-6);
        }
      }
      for (const sd of ['.L', '.R']) {
        expect(Math.abs(s.joints['shoulder' + sd].distanceTo(s.joints['elbow' + sd]) - R.len.upperArm)).toBeLessThan(1e-4);
        expect(Math.abs(s.joints['elbow' + sd].distanceTo(s.joints['wrist' + sd]) - R.len.forearm)).toBeLessThan(1e-4);
        expect(Math.abs(s.joints['hip' + sd].distanceTo(s.joints['knee' + sd]) - R.len.thigh)).toBeLessThan(1e-4);
        expect(Math.abs(s.joints['knee' + sd].distanceTo(s.joints['ankle' + sd]) - R.len.shin)).toBeLessThan(1e-4);
      }
    }
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(s.elbow[i]).toBeGreaterThanOrEqual(0);
        expect(s.elbow[i]).toBeLessThan(140);
        expect(s.knee[i]).toBeGreaterThan(40);
        expect(s.knee[i]).toBeLessThan(120);
        expect(s.wristBend[i]).toBeLessThan(40);
        expect(s.wristTwist[i]).toBeLessThan(45);
        expect(s.ankle[i]).toBeLessThan(45);
      }
    }
  });

  test('the grip uses natural finger bends, and the far forearm shares the wrist twist', () => {
    // Knuckle, middle and end finger joints within their anatomical range (radians).
    expect(GRIP_CURL.fingers).toBeLessThanOrEqual(1.62);
    expect(GRIP_CURL.tips).toBeLessThanOrEqual(1.95);
    expect(GRIP_CURL.ends).toBeLessThanOrEqual(1.4);
    // The thumb closes round the bar (a full grip, not a thumbless one).
    expect(GRIP_CURL.thumb).toBeGreaterThan(1.3);
    // Where the hand turns about the forearm, the far forearm turns part way with it.
    const { s } = frames[Math.round(N * 0.6)];
    const rot = (b: string) => new Quaternion().setFromRotationMatrix(new Matrix4().fromArray(s.matrices, R.bone[b] * 16).extractRotation(new Matrix4().fromArray(s.matrices, R.bone[b] * 16)));
    const between = (a: string, b: string) => (rot(a).angleTo(rot(b)) * 180) / Math.PI;
    expect(s.wristTwist[0]).toBeGreaterThan(10);
    const fore = between('forearm.L', 'forearmTwist.L'), hand = between('forearm.L', 'hand.L');
    expect(fore).toBeGreaterThan(s.wristTwist[0] * FOREARM_SHARE * 0.8);
    expect(fore).toBeLessThan(hand);
  });

  test('the arms move through the full range: near-straight at lockout, deep at the chest', () => {
    const elbows = frames.map((f) => f.s.elbow[0]);
    expect(Math.min(...elbows)).toBeLessThan(12);
    expect(Math.max(...elbows)).toBeGreaterThan(110);
  });

  test('glutes, upper back and head rest on the pad without sinking in', () => {
    const P = model.positions;
    const region = (test: (x: number, y: number, z: number) => boolean) =>
      Uint32Array.from(Array.from({ length: model.vertices }, (_, v) => v).filter((v) => test(P[v * 3], P[v * 3 + 1], P[v * 3 + 2])));
    const glutes = region((x, y, z) => Math.abs(x) < 2.2 && y > 0.4 && y < 3.2 && z < 0);
    const back = region((x, y, z) => Math.abs(x) < 2.2 && y > 4.5 && y < 8.4 && z < 0.2);
    const head = region((x, y, z) => y > 8.9 && z < 0.6);
    const overPad = (w: Float32Array, v: number) => Math.abs(w[v * 3]) < PAD.width / 2 && w[v * 3 + 2] > PAD.z0 && w[v * 3 + 2] < PAD.z1;
    for (const i of meshFrames) {
      const w = skin(i);
      let sink = 0;
      for (let v = 0; v < model.vertices; v++) {
        if (!overPad(w, v)) continue;
        const y = w[v * 3 + 1];
        if (y < PAD.top && y > PAD.top - PAD.thick) sink = Math.max(sink, PAD.top - y);
      }
      expect(sink).toBeLessThan(0.006);
      for (const r of [glutes, back, head]) {
        let low = Infinity;
        for (const v of r) if (overPad(w, v)) low = Math.min(low, w[v * 3 + 1]);
        expect(low - PAD.top).toBeLessThan(0.01);
      }
    }
  });

  test('feet stay planted flat on the floor and do not slide', () => {
    const ankles = frames.map((f) => f.s.joints['ankle.L'].clone());
    for (const a of ankles) expect(a.distanceTo(ankles[0])).toBeLessThan(1e-6);
    for (const i of meshFrames) {
      const w = skin(i);
      for (const side of [1, -1]) {
        let low = Infinity;
        for (const v of footVerts) if (Math.sign(w[v * 3]) === side) low = Math.min(low, w[v * 3 + 1]);
        expect(Math.abs(low)).toBeLessThan(0.006);
      }
    }
  });
});

describe('bench press clip: movement', () => {
  test('starts and ends at lockout, so the loop is seamless', () => {
    const a = clip.sample(0), b = clip.sample(0.9999);
    expect(a.props.bar!.distanceTo(b.props.bar!)).toBeLessThan(1e-4);
    expect(barPhase(0).p).toBe(0);
    expect(barPhase(PHASES.down + 0.01).p).toBe(1);
  });

  test('never stops for long: the only still moments are a brief lockout and a brief touch', () => {
    let still = 0, longest = 0;
    const fine = 1000;
    for (let i = 0; i < fine * 2; i++) {
      const a = clip.sample(i / fine).props.bar!, b = clip.sample((i + 1) / fine).props.bar!;
      still = a.distanceTo(b) < 1e-7 ? still + 1 : 0;
      longest = Math.max(longest, still);
    }
    // Under 0.35 s at normal speed, including across the loop's join.
    expect((longest / fine) * benchPress.seconds).toBeLessThan(0.35);
  });

  test('moves smoothly: no jumps, snaps or teleporting between frames', () => {
    const fine = 600;
    const pts = (s: Solved) => ['elbow.L', 'wrist.L', 'elbow.R', 'wrist.R', 'shoulder.L', 'head', 'knee.L'].map((k) => s.joints[k]);
    const seq = Array.from({ length: fine + 2 }, (_, i) => pts(solveBody(model, clip.sample(i / fine).body)));
    let worst = 0;
    for (let i = 1; i <= fine; i++) {
      seq[i].forEach((p, j) => {
        const acc = p.clone().multiplyScalar(2).sub(seq[i - 1][j]).sub(seq[i + 1][j]).length();
        worst = Math.max(worst, acc);
      });
    }
    // Second difference at 600 steps per loop, in metres: about 2 mm.
    expect(worst).toBeLessThan(0.002);
  });

  test('the bar comes down to the chest and presses back up and towards the face (a J curve)', () => {
    const top = clip.sample(0).props.bar!, bottom = clip.sample(PHASES.down + 0.02).props.bar!;
    expect(top.y - bottom.y).toBeGreaterThan(0.35);
    expect(bottom.z).toBeGreaterThan(top.z + 0.08);
    // Halfway up on the press, the bar is already closer to its top position (in z) than halfway down.
    const half = (t0: number, t1: number) => {
      for (let i = 0; i <= 400; i++) {
        const t = t0 + ((t1 - t0) * i) / 400;
        const b = clip.sample(t).props.bar!;
        if (Math.abs(b.y - (top.y + bottom.y) / 2) < 0.004) return b.z;
      }
      throw new Error('no midpoint');
    };
    expect(half(PHASES.touch, PHASES.up)).toBeLessThan(half(PHASES.holdTop, PHASES.down));
  });

  test('lockout is over the shoulders', () => {
    const { s, f } = frames[0];
    const sh = s.joints['shoulder.L'].clone().add(s.joints['shoulder.R']).multiplyScalar(0.5);
    expect(Math.abs(f.props.bar!.z - sh.z)).toBeLessThan(0.04);
  });
});

describe('demonstration registry', () => {
  test('every built-in exercise has an entry with muscles, equipment and steps', () => {
    for (const e of BUILT_IN_EXERCISES) {
      const a = EXERCISE_ASSETS[e.id];
      expect(a).toBeDefined();
      expect(a.name).toBe(e.name);
      expect(a.primary.length).toBeGreaterThan(0);
      expect(a.instructions.length).toBeGreaterThan(0);
      expect(a.character).toBe('allward-base-m');
    }
  });

  test('only verified exercises link an animation; everything else is marked in production', () => {
    const verified = Object.values(EXERCISE_ASSETS).filter((a) => a.status === 'verified');
    expect(verified.map((a) => a.id).sort()).toEqual(['ex-bench', 'ex-row', 'ex-chinup', 'ex-hlr', 'ex-dips', 'ex-plank', 'ex-crunch', 'ex-pushdown', 'ex-face-pull', 'ex-cable-crunch', 'ex-seated-row', 'ex-cable-fly', 'ex-leg-ext', 'ex-leg-curl', 'ex-ab-wheel', 'ex-russian', 'ex-kb-swing', 'ex-row-erg', 'ex-jump-rope', 'ex-run', 'ex-bss', 'ex-db-curl', 'ex-db-row', 'ex-deadlift', 'ex-glute-bridge', 'ex-hip-thrust', 'ex-lat-pulldown', 'ex-lateral', 'ex-leg-press', 'ex-ohp', 'ex-pullup', 'ex-pushup', 'ex-rdl', 'ex-single-leg-box-squat', 'ex-squat', 'ex-front-squat', 'ex-clean', 'ex-bike', 'ex-burpee', 'ex-lunge',
      'ex-hammer', 'ex-curl', 'ex-front-raise', 'ex-oh-tri-ext', 'ex-goblet', 'ex-rear-delt', 'ex-calf',
      'ex-cgbp', 'ex-db-bench', 'ex-db-fly', 'ex-skull', 'ex-incline-db', 'ex-db-shoulder', 'ex-incline-bench', 'ex-preacher'].sort());
    for (const a of Object.values(EXERCISE_ASSETS)) {
      if (a.status === 'verified') expect(a.clip && a.animationAsset).toBeTruthy();
      else { expect(a.clip).toBeNull(); expect(verifiedClip(a.id)).toBeNull(); }
    }
  });

  test('every exercise carries the audit fields, and every verified one its full configuration', () => {
    for (const a of Object.values(EXERCISE_ASSETS)) {
      expect(Object.keys(STATUS_LABEL)).toContain(a.status);
      expect(a.startingPose.length).toBeGreaterThan(10);
      if (a.status === 'verified') {
        expect(a.verifiedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(a.gripConstraints.length).toBeGreaterThan(10);
        expect(a.equipmentConfig.length).toBeGreaterThan(0);
        expect(a.durationSeconds).toBe(a.clip!.seconds);
        expect(a.camera?.ranges).toBe(a.clip!.views);
        expect(a.requirements).toEqual([]);
      } else {
        expect(a.verifiedOn).toBeNull();
        expect(a.camera).toBeNull();
        expect(a.durationSeconds).toBeNull();
      }
    }
    const sum = auditSummary();
    expect(Object.values(sum).reduce((x, y) => x + y, 0)).toBe(BUILT_IN_EXERCISES.length);
    expect(sum.verified).toBe(55);
  });

  test('the next clips to build are real, unverified exercises', () => {
    for (const id of NEXT_CLIPS) expect(EXERCISE_ASSETS[id]?.status).toBe('missingAnimation');
  });

  test('bench press highlights chest as main, triceps and front shoulders as assisting, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-bench'];
    expect(a.primary).toEqual(['chest']);
    expect([...a.secondary].sort()).toEqual(['frontDelts', 'triceps']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
  });
});
