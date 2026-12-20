/**
 * The automatic camera for 3D exercise demonstrations: every angle keeps the whole
 * figure and the equipment in shot, nothing solid hides the joints that matter, and
 * the near equipment is drawn see-through only where the clip asks for it.
 */
import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { humanModel } from '../src/features/gym/human/humanData';
import { benchPress } from '../src/features/gym/anim/clips/benchPress';
import {
  cameraFor, clipViews, directionOf, fitView, hitFraction, type Occluder, scoreView,
} from '../src/features/gym/anim/camera';
import { barbell, kitMaterials, seeThrough } from '../src/features/gym/anim/equipment';
import type { CameraPreset } from '../src/features/gym/anim/types';

const model = humanModel();
const views = clipViews(model, benchPress);

/** Largest |screen x| and |screen y| of the points, as fractions of the half-frame (1 = the edge). */
function reach(points: Vector3[], cam: CameraPreset, aspect: number) {
  const eye = new Vector3(...cam.eye), tg = new Vector3(...cam.target);
  const back = eye.clone().sub(tg).normalize();
  const right = new Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * aspect;
  let x = 0, y = 0;
  for (const p of points) {
    const q = p.clone().sub(eye);
    const depth = -q.dot(back);
    x = Math.max(x, Math.abs(q.dot(right) / depth) / tx);
    y = Math.max(y, Math.abs(q.dot(up) / depth) / ty);
  }
  return { x, y };
}

describe('sight-line tests', () => {
  const box: Occluder = { kind: 'box', min: [-1, -1, -1], max: [1, 1, 1] };
  const plate: Occluder = { kind: 'cylinderX', x0: 0.68, x1: 0.73, y: 0.7, z: 0, r: 0.225 };
  it('finds where a ray enters a box, and misses beside it', () => {
    expect(hitFraction(new Vector3(-3, 0, 0), new Vector3(3, 0, 0), box)).toBeCloseTo(2 / 6, 5);
    expect(hitFraction(new Vector3(-3, 2, 0), new Vector3(3, 2, 0), box)).toBe(Infinity);
    // Stops short of the box.
    expect(hitFraction(new Vector3(-3, 0, 0), new Vector3(-2, 0, 0), box)).toBe(Infinity);
  });
  it('blocks a ray through a plate and not one past its rim', () => {
    expect(hitFraction(new Vector3(3, 0.7, 0), new Vector3(0, 0.7, 0), plate)).toBeLessThan(1);
    expect(hitFraction(new Vector3(3, 0.7 + 0.3, 0), new Vector3(0, 0.7 + 0.3, 0), plate)).toBe(Infinity);
    // Along the bar's axis but outside the plate's width: misses.
    expect(hitFraction(new Vector3(0.5, 0.7, 2), new Vector3(0.5, 0.7, -2), plate)).toBe(Infinity);
  });
});

describe('framing', () => {
  it('keeps every point of the figure and equipment in frame, for any direction and screen shape', () => {
    for (const aspect of [6 / 5, 0.6, 16 / 9]) {
      for (const dir of [{ azimuth: 45, elevation: 30 }, { azimuth: 0, elevation: 10 }, { azimuth: 90, elevation: 60 }, { azimuth: -130, elevation: 25 }]) {
        const cam = fitView(views.study.cloud, dir, 30, aspect);
        const r = reach(views.study.cloud, cam, aspect);
        expect(r.x).toBeLessThanOrEqual(0.95);
        expect(r.y).toBeLessThanOrEqual(0.95);
        // And fills the frame (no huge empty margins): one side reaches the 6% margin.
        expect(Math.max(r.x, r.y)).toBeGreaterThan(0.9);
        // The camera looks along the requested direction.
        const back = new Vector3(...cam.eye).sub(new Vector3(...cam.target)).normalize();
        expect(back.dot(directionOf(dir))).toBeGreaterThan(0.9999);
      }
    }
  });

  it('keeps everything in frame when the viewer turns the camera, and limits how far it tilts', () => {
    for (const turn of [{ azimuth: 90, elevation: 0 }, { azimuth: -200, elevation: 40 }, { azimuth: 30, elevation: -60 }]) {
      const cam = cameraFor(views, benchPress, 'threeQuarter', 1.2, turn);
      const r = reach(views.study.cloud, cam, 1.2);
      expect(Math.max(r.x, r.y)).toBeLessThanOrEqual(0.95);
      const el = Math.asin(new Vector3(...cam.eye).sub(new Vector3(...cam.target)).normalize().y) * 180 / Math.PI;
      expect(el).toBeGreaterThanOrEqual(1.9);
      expect(el).toBeLessThanOrEqual(80.1);
    }
  });
});

describe('bench press camera angles', () => {
  it('chooses each angle from inside its range', () => {
    const v = views.views;
    const inRange = (a: number, ranges: [number, number][]) => ranges.some(([lo, hi]) => a >= lo - 1e-6 && a <= hi + 1e-6);
    for (const angle of ['threeQuarter', 'side', 'front'] as const) {
      expect(inRange(v[angle].azimuth, benchPress.views[angle].azimuth)).toBe(true);
      expect(v[angle].elevation).toBeGreaterThanOrEqual(benchPress.views[angle].elevation[0]);
      expect(v[angle].elevation).toBeLessThanOrEqual(benchPress.views[angle].elevation[1]);
    }
    // A true three-quarter view: well round from both the side and the end.
    const a = ((v.threeQuarter.azimuth % 180) + 180) % 180;
    expect(a).toBeGreaterThanOrEqual(30);
    expect(a).toBeLessThanOrEqual(150);
  });

  it('nothing solid hides the head, chest, shoulders, elbows or wrists at any point of the rep (3/4 and front)', () => {
    for (const angle of ['threeQuarter', 'front'] as const) expect(views.views[angle].visible).toBe(1);
  });

  it('a plain side view would be blocked by the near plate, so the side view draws it see-through', () => {
    const range = { ...benchPress.views.side, seeThrough: false };
    const solid = scoreView(views.study, views.views.side, range, benchPress.fov, benchPress.aspect);
    expect(solid.visible).toBeLessThan(0.9);
    expect(views.views.side.visible).toBe(1);
    expect(benchPress.views.threeQuarter.seeThrough).toBeFalsy();
  });

  it('is worked out once per figure and clip', () => {
    expect(clipViews(model, benchPress)).toBe(views);
  });
});

describe('see-through equipment', () => {
  it('fades only the near plate, hub, collar and sleeve, and restores them', () => {
    const mats = kitMaterials({ steel: '#cccccc', frame: '#333333', plate: '#111111', pad: '#111111', rubber: '#000000' });
    const bar = barbell(mats);
    const sided = () => bar.children.filter((o): o is Mesh => o instanceof Mesh && o.userData.side !== undefined);
    expect(sided().filter((m) => m.userData.side === 1).length).toBe(5);
    seeThrough(bar, 1);
    for (const m of sided()) {
      const mat = m.material as MeshStandardMaterial;
      expect(mat.transparent).toBe(m.userData.side === 1);
      if (m.userData.side === 1) expect(mat.opacity).toBeLessThan(0.3);
    }
    seeThrough(bar, 0);
    for (const m of sided()) expect((m.material as MeshStandardMaterial).transparent).toBe(false);
  });
});
