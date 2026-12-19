/**
 * The 3D scene for an exercise demonstration: the posed human figure (skinned
 * on the GPU, with crisp muscle and shorts outlines drawn per pixel), the
 * equipment as simple solids, a soft floor shadow, lights and the camera.
 *
 * Plain three.js with no React or platform code, so it runs the same on a
 * phone (expo-gl) and on the web.
 */
import {
  Bone, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight, Group,
  HemisphereLight, Material, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, Object3D, OrthographicCamera,
  VSMShadowMap, PlaneGeometry, Quaternion, Scene, ShadowMaterial, Skeleton, SkinnedMesh, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three';
import { FLOOR_Y, type Demo, type Tone } from '../demoRig';
import { CAMERA_PIVOT, demoBody, demoCamera, demoView, kitPrims, type DemoMuscles, type Prim, type Skel } from '../demoArt';
import type { Muscle } from '../guides';
import type { HumanModel, V3 } from './humanData';
import { poseHuman, toW } from './humanPose';

export type Palette = Record<Tone, string>;

const dirW = (v: V3) => new Vector3(v[0], -v[1], v[2]);
const UP = new Vector3(0, 1, 0);

/** Kit that is held in the hands (the hands close round it). */
const HELD = new Set(['plate', 'barFront', 'dumbbell', 'dumbbellSide', 'kettlebell', 'wheel', 'cable', 'rope']);

function maskOf(m: HumanModel, list: Muscle[]): Float32Array {
  const out = new Float32Array(m.vertices);
  for (const name of list) {
    const r = m.muscles[name];
    if (!r) continue;
    for (let i = 0; i < r.index.length; i++) {
      const v = r.value[i] / 255;
      if (v > out[r.index[i]]) out[r.index[i]] = v;
    }
  }
  return out;
}

function bodyMaterial(p: Palette): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: new Color(p.body), roughness: 0.48, metalness: 0 });
  const uShorts = { value: new Color(p.shorts) }, uWork = { value: new Color(p.work).multiplyScalar(0.86) }, uHelp = { value: new Color(p.work2).multiplyScalar(0.92) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uShorts = uShorts; sh.uniforms.uWork = uWork; sh.uniforms.uHelp = uHelp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aAo; attribute float aShorts; attribute float aWork; attribute float aHelp;
varying float vAo; varying float vShorts; varying float vWork; varying float vHelp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vAo = aAo; vShorts = aShorts; vWork = aWork; vHelp = aHelp;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uShorts; uniform vec3 uWork; uniform vec3 uHelp;
varying float vAo; varying float vShorts; varying float vWork; varying float vHelp;
float edgeOf(float v) { float w = fwidth(v) * 1.1 + 1e-4; return smoothstep(0.5 - w, 0.5 + w, v); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float shorts = edgeOf(vShorts);
float work = edgeOf(vWork);
float help = edgeOf(vHelp) * (1.0 - work);
diffuseColor.rgb = mix(diffuseColor.rgb, uHelp, help);
diffuseColor.rgb = mix(diffuseColor.rgb, uWork, work);
// The shorts stay on top; a worked muscle under them tints the fabric.
vec3 cloth = mix(uShorts, uWork, 0.42 * work + 0.22 * help);
diffuseColor.rgb = mix(diffuseColor.rgb, cloth, shorts);
// A fine darker seam round each highlighted muscle, for definition.
float seam = max(1.0 - abs(vWork - 0.5) / (fwidth(vWork) * 1.4 + 1e-4), 0.0) * step(0.02, vWork);
seam *= 1.0 - shorts;
seam = max(seam, max(1.0 - abs(vHelp - 0.5) / (fwidth(vHelp) * 1.4 + 1e-4), 0.0) * step(0.02, vHelp) * (1.0 - work) * (1.0 - shorts));
diffuseColor.rgb *= (1.0 - 0.28 * seam) * mix(1.0, vAo, 0.9 + 0.1 * shorts);`);
  };
  return mat;
}

// ── Equipment ────────────────────────────────────────────────────────────────

const unitCyl = new CylinderGeometry(1, 1, 1, 24, 1);
const unitSphere = new SphereGeometry(1, 28, 18);

function place(o: Object3D, centre: Vector3, axis: Vector3) {
  o.position.copy(centre);
  o.quaternion.copy(new Quaternion().setFromUnitVectors(UP, axis.clone().normalize()));
}

/** A cylinder along local y from y0 to y1. */
function cylPart(mat: Material, r: number, y0: number, y1: number): Mesh {
  const m = new Mesh(unitCyl, mat);
  m.scale.set(r, Math.abs(y1 - y0), r);
  m.position.y = (y0 + y1) / 2;
  m.castShadow = true;
  return m;
}

interface KitSlot { key: string; obj: Object3D; update?: (p: Prim) => void }

class Kit {
  slots: KitSlot[] = [];
  group = new Group();
  mats: Record<string, MeshStandardMaterial>;
  constructor(p: Palette) {
    const m = (tone: Tone, rough: number, metal = 0) => new MeshStandardMaterial({ color: new Color(p[tone]), roughness: rough, metalness: metal });
    this.mats = {
      kit: m('kit', 0.55, 0.2), kitDark: m('kitDark', 0.6, 0.1), kitLight: m('kitLight', 0.32, 0.65),
      pad: m('pad', 0.8), frame: m('frame', 0.45, 0.35), floor: m('floor', 0.9),
    };
  }
  mat(tone: Tone) { return this.mats[tone] ?? this.mats.kit; }

  build(p: Prim): KitSlot {
    switch (p.k) {
      case 'tube':
      case 'cyl': {
        const g = new Group();
        const main = cylPart(this.mat(p.tone), 1, -0.5, 0.5);
        g.add(main);
        if (p.k === 'cyl' && p.detail) {
          const hub = cylPart(this.mat(p.detail === 'plate' ? 'kitLight' : 'kitDark'), 1, -0.5, 0.5);
          hub.name = 'hub';
          g.add(hub);
        }
        return {
          key: `${p.k}${p.tone}${p.k === 'cyl' ? p.detail ?? '' : ''}`, obj: g, update: (q) => {
            if (q.k === 'tube') {
              const a = toW(q.a), b = toW(q.b);
              const d = b.clone().sub(a);
              place(g, a.add(b).multiplyScalar(0.5), d.lengthSq() > 1e-9 ? d : UP);
              main.scale.set(q.r, Math.max(d.length(), 0.01), q.r);
            } else if (q.k === 'cyl') {
              place(g, toW(q.c), dirW(q.axis));
              main.scale.set(q.r, q.half * 2, q.r);
              const hub = g.getObjectByName('hub');
              if (hub) hub.scale.set(q.r * (q.detail === 'plate' ? 0.24 : 0.3), q.half * 2 + 0.4, q.r * (q.detail === 'plate' ? 0.24 : 0.3));
            }
          },
        };
      }
      case 'block': {
        const geo = new BufferGeometry();
        geo.setAttribute('position', new BufferAttribute(new Float32Array(36 * 3), 3));
        const mesh = new Mesh(geo, this.mat(p.tone));
        mesh.castShadow = true; mesh.receiveShadow = true;
        const faces = [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
        return {
          key: `block${p.tone}`, obj: mesh, update: (q) => {
            if (q.k !== 'block') return;
            const c = q.corners.map(toW);
            const centre = c.reduce((s, v) => s.add(v), new Vector3()).multiplyScalar(1 / 8);
            const arr = geo.attributes.position.array as Float32Array;
            let o = 0;
            for (const f of faces) {
              let [a, b, cc, d] = f.map((i) => c[i]);
              // Wind each face outwards.
              const n = new Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a));
              const fc = a.clone().add(b).add(cc).add(d).multiplyScalar(0.25);
              if (n.dot(fc.sub(centre)) < 0) [b, d] = [d, b];
              for (const v of [a, b, cc, a, cc, d]) { arr[o++] = v.x; arr[o++] = v.y; arr[o++] = v.z; }
            }
            geo.attributes.position.needsUpdate = true;
            geo.computeVertexNormals();
            geo.computeBoundingSphere();
          },
        };
      }
      case 'barbell': {
        const g = new Group();
        const bar = this.mat('kitLight'), plate = this.mat('kit');
        const at = p.plateAt;
        g.add(cylPart(bar, 1.2, -(at - 4), at - 4));
        for (const s of [-1, 1]) {
          g.add(cylPart(bar, 1.7, s * (at - 4), s * (at + 14)));
          g.add(cylPart(plate, 2.8, s * (at - 6.2), s * (at - 3.8)));
          g.add(cylPart(plate, p.plateR, s * (at - 2.8), s * (at + 2.8)));
          g.add(cylPart(plate, p.plateR * 0.68, s * (at + 2.8), s * (at + 6.4)));
        }
        return { key: `barbell${p.plateR}${at}`, obj: g, update: (q) => { if (q.k === 'barbell') place(g, toW(q.c), dirW(q.axis)); } };
      }
      case 'dumbbell': {
        const g = new Group();
        const bar = this.mat('kitLight'), head = this.mat('kit');
        g.add(cylPart(bar, 1.4, -7, 7));
        for (const s of [-1, 1]) {
          g.add(cylPart(head, 6.6, s * 6.3, s * 10.7));
          g.add(cylPart(head, 5.2, s * 10.7, s * 12.8));
        }
        return { key: 'dumbbell', obj: g, update: (q) => { if (q.k === 'dumbbell') place(g, toW(q.c), dirW(q.axis)); } };
      }
      case 'bell': {
        const g = new Group();
        const ball = new Mesh(unitSphere, this.mat('kit'));
        ball.scale.setScalar(9.5); ball.position.y = -11; ball.castShadow = true;
        const handle = new Mesh(new TorusGeometry(5, 1.3, 12, 28), this.mat('kit'));
        handle.position.y = -3; handle.castShadow = true;
        g.add(ball, handle);
        return {
          key: 'bell', obj: g, update: (q) => {
            if (q.k !== 'bell') return;
            // Local −y along the forearm (away from the hand); the handle's ring faces across the body.
            place(g, toW(q.hand), dirW(q.fore).multiplyScalar(-1));
          },
        };
      }
      case 'rope': {
        const mesh = new Mesh(new BufferGeometry(), this.mat('kitLight'));
        mesh.castShadow = true;
        return {
          key: 'rope', obj: mesh, update: (q) => {
            if (q.k !== 'rope') return;
            mesh.geometry.dispose();
            mesh.geometry = new TubeGeometry(new CatmullRomCurve3(q.pts.map(toW)), 40, 0.8, 6, false);
          },
        };
      }
      case 'ball': {
        const mesh = new Mesh(unitSphere, this.mat(p.tone));
        mesh.castShadow = true;
        return { key: `ball${p.tone}`, obj: mesh, update: (q) => { if (q.k === 'ball') { mesh.position.copy(toW(q.c)); mesh.scale.setScalar(q.r); } } };
      }
    }
  }

  update(prims: Prim[]) {
    prims.forEach((p, i) => {
      let slot = this.slots[i];
      const want = this.keyOf(p);
      if (!slot || slot.key !== want) {
        if (slot) this.group.remove(slot.obj);
        slot = { ...this.build(p), key: want };
        this.slots[i] = slot;
        this.group.add(slot.obj);
      }
      slot.obj.visible = true;
      slot.update?.(p);
    });
    for (let i = prims.length; i < this.slots.length; i++) this.slots[i].obj.visible = false;
  }

  keyOf(p: Prim): string {
    switch (p.k) {
      case 'tube': return `tube${p.tone}`;
      case 'cyl': return `cyl${p.tone}${p.detail ?? ''}`;
      case 'block': return `block${p.tone}`;
      case 'barbell': return `barbell${p.plateR}${p.plateAt}`;
      case 'ball': return `ball${p.tone}`;
      default: return p.k;
    }
  }
}

// ── Framing ──────────────────────────────────────────────────────────────────

const boxCache = new WeakMap<Demo, Map<string, [number, number, number, number]>>();

/**
 * The drawn demo's 6:5 framing, grown where needed to fit the figure's head and
 * hands through the whole movement (the real body's head sits a little higher).
 */
export function demoBox3D(model: HumanModel, demo: Demo, muscles: DemoMuscles): [number, number, number, number] {
  const key = `${muscles.primary.join(',')}|${muscles.secondary.join(',')}`;
  let byKey = boxCache.get(demo);
  if (!byKey) boxCache.set(demo, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit) return hit;
  const [bx, by, bw, bh] = demoView(demo, muscles).box;
  let x0 = bx, y0 = by, x1 = bx + bw, y1 = by + bh;
  const cam = demoCamera(demo, muscles);
  const bone: Record<string, number> = {};
  model.bones.forEach((b, i) => (bone[b.name] = i));
  const L = model.landmarks;
  const pts: [string, string, number][] = [['headTop', 'head', 4], ['headC', 'head', 13], ['grip.L', 'hand.L', 8], ['grip.R', 'hand.R', 8], ['elbow.L', 'forearm.L', 6], ['elbow.R', 'forearm.R', 6]];
  const mat = new Matrix4();
  for (let i = 0; i < 16; i++) {
    const { s } = demoBody(demo, i / 16);
    const pose = poseHuman(model, s, { holding: false, floor: demo.floor !== false });
    for (const [lm, b, r] of pts) {
      const v = new Vector3(...L[lm]).applyMatrix4(mat.fromArray(pose.matrices, bone[b] * 16));
      const q: V3 = [v.x - CAMERA_PIVOT[0], -v.y - CAMERA_PIVOT[1], v.z - CAMERA_PIVOT[2]];
      const sx = CAMERA_PIVOT[0] + q[0] * cam.R[0] + q[1] * cam.R[1] + q[2] * cam.R[2];
      const sy = CAMERA_PIVOT[1] + q[0] * cam.D[0] + q[1] * cam.D[1] + q[2] * cam.D[2];
      x0 = Math.min(x0, sx - r - 4); x1 = Math.max(x1, sx + r + 4);
      y0 = Math.min(y0, sy - r - 4); y1 = Math.max(y1, sy + r + 4);
    }
  }
  let w = x1 - x0, h = y1 - y0;
  if (w / h > 1.2) h = w / 1.2; else w = h * 1.2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const out: [number, number, number, number] = [cx - w / 2, cy - h / 2, w, h];
  byKey.set(key, out);
  return out;
}

// ── The scene ────────────────────────────────────────────────────────────────

export interface DemoScene {
  render: (t: number) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

/**
 * Builds the scene into an existing WebGL renderer. `box` framing and camera
 * match the drawn demos, so the figure sits the same way in its card.
 */
export function createDemoScene(renderer: WebGLRenderer, model: HumanModel, demo: Demo, muscles: DemoMuscles, palette: Palette, background: string): DemoScene {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = demo.floor !== false;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearColor(new Color(background), 1);

  const scene = new Scene();
  const cam = demoCamera(demo, muscles);
  const R = dirW(cam.R), D = dirW(cam.D), V = dirW(cam.V), Lt = dirW(cam.L);
  const pivot = toW(CAMERA_PIVOT);

  // Lights: a soft sky, a key light matching the drawn demos, a fill and a rim from behind.
  scene.add(new HemisphereLight(0xffffff, 0x353a37, 1.0));
  const key = new DirectionalLight(0xffffff, 3.3);
  key.position.copy(pivot.clone().add(Lt.clone().multiplyScalar(300)));
  key.target.position.copy(pivot);
  scene.add(key, key.target);
  const fill = new DirectionalLight(0xffffff, 0.45);
  fill.position.copy(pivot.clone().add(R.clone().multiplyScalar(300)).add(V.clone().multiplyScalar(120)));
  scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 1.0);
  rim.position.copy(pivot.clone().add(V.clone().multiplyScalar(-300)).add(UP.clone().multiplyScalar(200)));
  scene.add(rim);

  // ── Body ──
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(model.positions, 3));
  geo.setAttribute('normal', new BufferAttribute(model.normals, 3));
  geo.setIndex(new BufferAttribute(model.index, 1));
  geo.setAttribute('skinIndex', new BufferAttribute(model.skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(model.skinWeight, 4, true));
  geo.setAttribute('aAo', new BufferAttribute(model.ao, 1, true));
  geo.setAttribute('aShorts', new BufferAttribute(model.shorts, 1, true));
  geo.setAttribute('aWork', new BufferAttribute(maskOf(model, muscles.primary), 1));
  geo.setAttribute('aHelp', new BufferAttribute(maskOf(model, muscles.secondary.filter((x) => !muscles.primary.includes(x))), 1));
  const bodyMat = bodyMaterial(palette);
  const body = new SkinnedMesh(geo, bodyMat);
  const bones = model.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = false; return b; });
  for (const b of bones) scene.add(b);
  const skeleton = new Skeleton(bones, bones.map(() => new Matrix4()));
  body.bind(skeleton, new Matrix4());
  body.frustumCulled = false;
  body.castShadow = true;
  scene.add(body);

  // ── Kit and floor ──
  const kit = new Kit(palette);
  scene.add(kit.group);
  const holding = (demo.kit ?? []).some((k) => HELD.has(k.t));
  let floor: Mesh | undefined;
  if (demo.floor !== false) {
    floor = new Mesh(new PlaneGeometry(400, 400), new ShadowMaterial({ color: 0x000000, opacity: new Color(background).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? 0.16 : 0.32 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -FLOOR_Y;
    floor.receiveShadow = true;
    scene.add(floor);
    // A shadow light from nearly straight above, so the body leaves a soft contact shadow.
    const shadowLight = new DirectionalLight(0xffffff, 0.12);
    shadowLight.position.copy(pivot.clone().add(new Vector3(-30, 400, 40)));
    shadowLight.target.position.copy(pivot);
    shadowLight.castShadow = true;
    shadowLight.shadow.mapSize.set(1024, 1024);
    shadowLight.shadow.radius = 14;
    shadowLight.shadow.blurSamples = 16;
    shadowLight.shadow.bias = -0.0008;
    const sc = shadowLight.shadow.camera;
    sc.left = -160; sc.right = 160; sc.top = 160; sc.bottom = -160; sc.near = 50; sc.far = 800;
    scene.add(shadowLight, shadowLight.target);
  }

  // ── Camera: orthographic, matching the drawn demos' framing ──
  const box = demoBox3D(model, demo, muscles);
  const camera = new OrthographicCamera(box[0] - CAMERA_PIVOT[0], box[0] + box[2] - CAMERA_PIVOT[0], -(box[1] - CAMERA_PIVOT[1]), -(box[1] + box[3] - CAMERA_PIVOT[1]), 1, 2000);
  camera.position.copy(pivot.clone().add(V.clone().multiplyScalar(800)));
  camera.up.copy(D.clone().multiplyScalar(-1));
  camera.lookAt(pivot);
  camera.updateProjectionMatrix();

  const tmp = new Matrix4();
  const render = (t: number) => {
    const { j, s } = demoBody(demo, t);
    const pose = poseHuman(model, s, { holding, floor: demo.floor !== false });
    bones.forEach((b, i) => { b.matrix.copy(tmp.fromArray(pose.matrices, i * 16)); });
    // Equipment follows where the hands actually are.
    const held: Skel = { ...s, arms: s.arms.map((a, i) => ({ ...a, end: pose.grips[i] })) };
    const prims = (demo.kit ?? []).flatMap((k) => kitPrims(k, j, held, ((t % 1) + 1) % 1, demo));
    kit.update(prims);
    renderer.render(scene, camera);
  };

  return {
    render,
    resize: (w, h) => renderer.setSize(w, h, false),
    dispose: () => {
      geo.dispose();
      bodyMat.dispose();
      floor?.geometry.dispose();
      Object.values(kit.mats).forEach((m) => m.dispose());
      kit.group.traverse((o) => { if (o instanceof Mesh && o.geometry !== unitCyl && o.geometry !== unitSphere) o.geometry.dispose(); });
      renderer.dispose();
    },
  };
}
