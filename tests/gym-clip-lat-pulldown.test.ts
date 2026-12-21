/**
 * Verification for the lat pulldown demonstration (see tests/helpers/clipChecks.ts for the
 * checks every clip shares).
 */
import { Mesh, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { rigOf, verticesOf } from '../src/features/gym/anim/rig';
import {
  barContact, CHEST_Y, depressAt, FEET, fitLatPulldown, frontRegion, GRIP, LAT_BAR, latPulldown, PHASES, pullAt, rollerGap,
  ROLLER, seatRegion, thighTops, TOP_ELBOW,
} from '../src/features/gym/anim/clips/latPulldown';
import { kitMaterials, latPulldownMachine } from '../src/features/gym/anim/equipment';
import { lowest } from '../src/features/gym/anim/clips/common';
import { EXERCISE_ASSETS } from '../src/features/gym/anim/registry';
import {
  expectGoodCamera, expectRealBones, expectSeamless, longestStill, lowestPoints, sampleClip, skinner, worstJerk,
} from './helpers/clipChecks';

const model = humanModel();
const R = rigOf(model);
const N = 120;
const frames = sampleClip(model, latPulldown, N);
const skin = skinner(model, frames);
const prepared = latPulldown.prepare(model);
const machine = prepared.kit!.pulldown!;
const f = fitLatPulldown(model);
const names = (sd: string) => ['hand', 'fingers', 'fingerTips', 'fingerEnds', 'thumb'].map((n) => R.bone[n + sd]);
const handSet = new Set(verticesOf(model, [...names('.L'), ...names('.R')], 0.3));
const footVerts = verticesOf(model, [R.bone['foot.L'], R.bone['foot.R']], 0.5);
const topFrame = frames[0];
const bottomFrame = frames.find((x) => x.t >= (PHASES.pull + PHASES.squeeze) / 2)!;
const meshFrames = [...Array.from({ length: N / 8 }, (_, i) => i * 8), Math.round(N * PHASES.pull), Math.round(N * PHASES.squeeze) - 1];
const mid = (s: (typeof frames)[number]['s'], a: string) => s.joints[a + '.L'].clone().add(s.joints[a + '.R']).multiplyScalar(0.5);
const front = frontRegion(model), seat = seatRegion(model), thighs = thighTops(model);
const deg = (r: number) => (r * 180) / Math.PI;
/** Lean back of the hip-to-neck line from vertical (degrees). */
const lean = (s: (typeof frames)[number]['s']) => {
  const d = s.joints.neck.clone().sub(mid(s, 'hip'));
  return deg(Math.atan2(-d.z, d.y));
};
/** Distance from a point to the lat bar's centre line (its straight middle and angled ends), minus its radius. */
function barDistance(x: number, y: number, z: number, bar: Vector3): number {
  const ax = Math.abs(x - bar.x);
  if (ax > LAT_BAR.end + 0.01) return Infinity;
  const cy = ax > LAT_BAR.straight ? bar.y - (LAT_BAR.drop * (ax - LAT_BAR.straight)) / (LAT_BAR.end - LAT_BAR.straight) : bar.y;
  return Math.hypot(y - cy, z - bar.z) - LAT_BAR.r - (ax > LAT_BAR.straight ? 0.006 : 0);
}

describe('lat pulldown clip: machine, bar and cable', () => {
  test('both hands hold the bar overhand, a little wider than the shoulders', () => {
    for (const { s, f: fr } of frames) {
      for (const i of [0, 1]) expect(s.grips[i].distanceTo(fr.body.arms[i].grip)).toBeLessThan(0.003);
      expect(fr.body.arms[0].axis.x).toBeLessThan(0);
      expect(GRIP).toBeGreaterThan(s.joints['shoulder.L'].x + 0.05);
      expect(GRIP).toBeLessThan(LAT_BAR.straight);
    }
  });

  test('the bar travels straight down and up in front of the face, the cable straight up to the pulley over it', () => {
    for (const { f: fr, s } of frames) {
      const bar = fr.props.bar!;
      expect(bar.x).toBe(0);
      expect(Math.abs(bar.z - machine.barZ)).toBeLessThan(1e-9);
      // Never behind the neck: in front of the shoulders and the face.
      expect(bar.z).toBeGreaterThan(mid(s, 'shoulder').z);
      expect(bar.z).toBeGreaterThan(s.joints.headC.z);
    }
    expect(machine.pulleyY).toBeGreaterThan(f.top.y + 0.3);
    expect(f.top.y - f.bottom.y).toBeGreaterThan(0.5);
  });

  test('the bar passes the face and chest without touching, and comes to rest on the top of the chest', () => {
    for (const { s, f: fr } of frames) expect(barContact(model, s, front, fr.props.bar!).gap).toBeGreaterThan(-0.002);
    const c = barContact(model, bottomFrame.s, front, bottomFrame.f.props.bar!);
    expect(c.gap).toBeLessThan(0.006);
    expect(Math.abs(model.positions[c.v * 3 + 1] - CHEST_Y)).toBeLessThan(0.3);
    // Well clear of the face on the way down.
    const half = frames.find((x) => x.t >= (PHASES.top + PHASES.pull) / 2)!;
    expect(barContact(model, half.s, front, half.f.props.bar!).gap).toBeGreaterThan(0.05);
  });

  test('no part of the bar passes through the arms, head or body (only the hands hold it)', () => {
    for (const i of meshFrames) {
      const w = skin(i), bar = frames[i].f.props.bar!;
      let m = Infinity;
      for (let v = 0; v < model.vertices; v++) if (!handSet.has(v)) m = Math.min(m, barDistance(w[v * 3], w[v * 3 + 1], w[v * 3 + 2], bar));
      expect(m).toBeGreaterThan(-0.002);
    }
  });

  test('seated: the glutes rest on the seat, the thighs just under the knee roller, the feet flat and planted', () => {
    const a0 = frames[0].s.joints['ankle.L'];
    for (const { s } of frames) {
      const onSeat = lowest(model, s, seat) - machine.seatTop;
      expect(onSeat).toBeLessThan(0);
      expect(onSeat).toBeGreaterThan(-0.012);
      const r = rollerGap(model, s, thighs, { y: machine.rollerY, z: machine.rollerZ });
      expect(r).toBeGreaterThan(-0.001);
      expect(r).toBeLessThan(0.008);
      expect(s.joints['ankle.L'].distanceTo(a0)).toBeLessThan(1e-6);
      expect(Math.abs(s.joints['ankle.L'].x - s.joints['ankle.R'].x - 2 * FEET.half)).toBeLessThan(0.002);
    }
    for (const i of meshFrames) {
      const w = skin(i);
      expect(lowestPoints(w, handSet).body).toBeGreaterThan(-0.004);
      for (const side of [1, -1]) {
        let lo = Infinity;
        for (const v of footVerts) if (Math.sign(w[v * 3]) === side) lo = Math.min(lo, w[v * 3 + 1]);
        expect(Math.abs(lo)).toBeLessThan(0.006);
      }
    }
  });

  test('the weight stack rises half as far as the bar comes down, and the cable follows the bar', () => {
    const g = latPulldownMachine(kitMaterials({ steel: '#ccc', frame: '#444', plate: '#222', pad: '#333', rubber: '#111' }), machine);
    const meshes = () => { const out: Mesh[] = []; g.traverse((o) => { if (o instanceof Mesh) out.push(o); }); return out; };
    const at = (bar: Vector3) => { g.userData.update({ bar }); g.updateMatrixWorld(true); return meshes().map((m) => m.getWorldPosition(new Vector3()).y); };
    const top = at(f.top), bottom = at(f.bottom);
    const rises = top.map((y, i) => bottom[i] - y).filter((d) => Math.abs(d) > 1e-6);
    // The lifted plates rise by half the travel; the cable's two moving runs change length.
    const half = (f.top.y - f.bottom.y) / 2;
    expect(rises.filter((d) => Math.abs(d - half) < 1e-6).length).toBeGreaterThanOrEqual(6);
  });
});

describe('lat pulldown clip: body', () => {
  test('bones keep their real lengths and every joint stays connected', () => expectRealBones(model, frames));

  test('at the top the arms are straight overhead (not locked); at the bottom the elbows are down by the sides', () => {
    for (const i of [0, 1]) expect(Math.abs(topFrame.s.elbow[i] - TOP_ELBOW)).toBeLessThan(3);
    const s = bottomFrame.s;
    for (const [sd, sx] of [['.L', 1], ['.R', -1]] as const) {
      const el = s.joints['elbow' + sd], sh = s.joints['shoulder' + sd];
      expect(sh.y - el.y).toBeGreaterThan(0.1);
      // Out to the sides, wider than the shoulders.
      expect(el.x * sx).toBeGreaterThan(sh.x * sx + 0.1);
    }
  });

  test('leans back a little, more at the bottom, but never swings', () => {
    const leans = frames.map((x) => lean(x.s));
    expect(Math.min(...leans)).toBeGreaterThan(5);
    expect(Math.max(...leans)).toBeLessThan(25);
    expect(Math.max(...leans) - Math.min(...leans)).toBeLessThan(10);
    expect(lean(bottomFrame.s)).toBeGreaterThan(lean(topFrame.s));
  });

  test('the shoulder blades set down first, before the elbows do most of the bending', () => {
    expect(depressAt(0.35) - depressAt(0)).toBeGreaterThan(0.95 * (depressAt(1) - depressAt(0)));
  });

  test('joints stay within natural ranges', () => {
    for (const { s } of frames) {
      for (const i of [0, 1]) {
        expect(Math.abs(s.knee[i] - 90)).toBeLessThan(5);
        expect(s.ankle[i]).toBeLessThan(30);
        expect(s.elbow[i]).toBeLessThan(160);
        expect(s.wristBend[i]).toBeLessThan(42);
        expect(s.wristTwist[i]).toBeLessThan(48);
      }
    }
  });

  test('the fit is done once per figure', () => {
    expect(fitLatPulldown(model)).toBe(fitLatPulldown(model));
    expect(ROLLER.gap).toBeGreaterThan(0.02);
  });
});

describe('lat pulldown clip: movement', () => {
  test('starts and ends with the arms straight, so the loop is seamless', () => {
    expect(pullAt(0)).toBe(0);
    expect(pullAt(PHASES.squeeze - 0.001)).toBeGreaterThan(0.99);
    expectSeamless(model, latPulldown);
  });

  test('moves smoothly: no jumps, snaps or teleporting', () => {
    expect(worstJerk(model, latPulldown, ['elbow.L', 'wrist.L', 'shoulder.L', 'head', 'headC'])).toBeLessThan(0.002);
  });

  test('never stops for long', () => {
    expect(longestStill(model, latPulldown, ['elbow.L', 'wrist.L'])).toBeLessThan(0.35);
  });

  test('lets the bar rise more slowly than it pulls down', () => {
    expect(PHASES.up - PHASES.squeeze).toBeGreaterThan(1.3 * (PHASES.pull - PHASES.top));
  });
});

describe('lat pulldown clip: camera and highlighting', () => {
  test('every angle keeps the arms, shoulders and back in clear view', () => {
    expectGoodCamera(model, latPulldown);
  });

  test('lats are the main muscle, biceps and upper back assist, on real muscle regions', () => {
    const a = EXERCISE_ASSETS['ex-lat-pulldown'];
    expect(a.primary).toEqual(['lats']);
    expect(a.secondary).toEqual(['biceps', 'upperBack']);
    for (const m of [...a.primary, ...a.secondary]) expect(model.muscles[m]?.index.length).toBeGreaterThan(100);
    expect(a.equipmentConfig).toEqual(['latPulldown']);
  });
});

