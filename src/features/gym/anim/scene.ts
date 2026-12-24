/**
 * The 3D stage for a clip: the skinned figure, the clip's equipment, soft studio
 * lights, a dark charcoal floor that fades into the background with soft contact
 * shadows, and a camera chosen automatically for each angle (camera.ts). The
 * camera never moves during playback; the viewer picks an angle or drags to turn it.
 *
 * Plain three.js, no React, so it runs the same on a phone (expo-gl) and on the web.
 */
import {
  Bone, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh,
  MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Skeleton, SkinnedMesh,
  VSMShadowMap, WebGLRenderer,
} from 'three';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';
import { bodyMaterial, maskOf, type Palette } from './bodyMaterial';
import { adjustableBench, barbell, preacherBench, crossBench, ezBar, placeEzBar, disposeGroup, latPulldownMachine, legPressMachine, dumbbell, exerciseMat, flatBench, kitMaterials, placeDumbbell, plyoBox, pullUpStation, dipStation, cableColumn, rowStation, crossoverStation, legMachine, abWheel, medicineBall, stationaryBike, kettlebell, rowingMachine, skippingRope, treadmill, seeThrough, squatStands, utilityBench } from './equipment';
import { ROPE } from './clips/jumpRope';
import { cameraFor, clipViews, type ViewDirection } from './camera';
import { solveBody } from './rig';
import { modelFor } from './seated';
import type { CameraAngle, Clip, PropState } from './types';
import { BAR_PAD } from './clips/hipThrust';

export interface ClipMuscles { primary: Muscle[]; secondary: Muscle[] }

export interface ClipScene {
  /** Draws the loop at t (0–1). */
  render: (t: number) => void;
  resize: (width: number, height: number) => void;
  /** Chooses an angle, optionally turned by the viewer (degrees). */
  setCamera: (angle: CameraAngle, turn?: ViewDirection) => void;
  setMuscles: (show: boolean) => void;
  dispose: () => void;
  /** The camera, for inspection tools. */
  camera: PerspectiveCamera;
}

export function createClipScene(
  renderer: WebGLRenderer, baseModel: HumanModel, clip: Clip, muscles: ClipMuscles, palette: Palette, background: string, angle: CameraAngle,
): ClipScene {
  const model = modelFor(baseModel, clip);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearColor(new Color(background), 1);
  const prepared = clip.prepare(model);
  const scene = new Scene();

  // ── Lights: a soft studio that turns with the camera (so every angle is lit the same way):
  // a broad key above and 50° to one side of the camera for shape, a low fill from the other
  // side, a rim from behind that separates the figure from the dark background, and a gentle
  // sky/floor ambient. No hard white hot-spots: the key is broad and the skin is matte. ──
  const bgL = new Color(background).getHSL({ h: 0, s: 0, l: 0 }).l;
  scene.add(new HemisphereLight(0xf0f3f1, 0x2a302d, 0.66));
  const key = new DirectionalLight(0xfffcf6, 2.35);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 9;
  key.shadow.blurSamples = 16;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.012;
  const sc = key.shadow.camera;
  sc.left = -1.6; sc.right = 1.6; sc.top = 1.6; sc.bottom = -1.6; sc.near = 0.5; sc.far = 8;
  key.target.position.set(0, 0.45, 0);
  scene.add(key, key.target);
  const fill = new DirectionalLight(0xeef3ff, 0.7);
  const rim = new DirectionalLight(0xffffff, 1.35);
  const kick = new DirectionalLight(0xffffff, 0.62);
  scene.add(fill, rim, kick);
  /** Places a light at an azimuth/elevation (degrees) round the stage. */
  const at = (l: DirectionalLight, az: number, el: number, r = 3.6) => {
    const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    l.position.set(Math.cos(e) * Math.cos(a) * r, 0.45 + Math.sin(e) * r, Math.cos(e) * Math.sin(a) * r);
  };
  const lightFrom = (camAz: number) => {
    // The key sits on the head side of the camera, so shadows fall away from the viewer.
    const towardHead = Math.sin((camAz * Math.PI) / 180) >= 0 ? -1 : 1;
    at(key, camAz + towardHead * 50, 58);
    at(fill, camAz - towardHead * 65, 18);
    at(rim, camAz + 180 + towardHead * 25, 38);
    at(kick, camAz + 180 - towardHead * 60, 12);
  };

  // ── Figure ──
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(model.positions, 3));
  geo.setAttribute('normal', new BufferAttribute(model.normals, 3));
  geo.setIndex(new BufferAttribute(model.index, 1));
  geo.setAttribute('skinIndex', new BufferAttribute(model.skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(model.skinWeight, 4, true));
  geo.setAttribute('aAo', new BufferAttribute(model.ao, 1, true));
  geo.setAttribute('aShorts', new BufferAttribute(model.shorts, 1, true));
  geo.setAttribute('aWork', new BufferAttribute(maskOf(model, muscles.primary, clip.side), 1));
  geo.setAttribute('aHelp', new BufferAttribute(maskOf(model, muscles.secondary.filter((m) => !muscles.primary.includes(m)), clip.side), 1));
  const bodyMat = bodyMaterial(palette);
  const body = new SkinnedMesh(geo, bodyMat);
  const bones = model.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = false; return b; });
  for (const b of bones) scene.add(b);
  body.bind(new Skeleton(bones, bones.map(() => new Matrix4())), new Matrix4());
  body.frustumCulled = false;
  body.castShadow = true;
  body.receiveShadow = true;
  scene.add(body);

  // ── Equipment ──
  const mats = kitMaterials({ steel: palette.kitLight, frame: palette.frame, plate: palette.kit, pad: palette.pad, rubber: palette.kitDark });
  const kit = new Group();
  scene.add(kit);
  let bar: Group | undefined;
  const bells: Group[] = [];
  const first = prepared.sample(0);
  const has = (k: Clip['equipment'][number]) => clip.equipment.includes(k);
  const layout = prepared.kit ?? clip.kit;
  if (has('flatBench')) kit.add(flatBench(mats, first.props.hooks ?? 1.1));
  if (has('mat') && layout?.mat) kit.add(exerciseMat(mats, layout.mat));
  if (has('box') && layout?.box) kit.add(plyoBox(mats, layout.box));
  if (has('utilityBench') && layout?.bench) kit.add(utilityBench(mats, layout.bench));
  if (has('pullUpBar') && layout?.pullUpBar) kit.add(pullUpStation(mats, layout.pullUpBar));
  if (has('dipStation') && layout?.dipStation) kit.add(dipStation(mats, layout.dipStation));
  if (has('squatStands') && layout?.stands) kit.add(squatStands(mats, layout.stands, first.props.hooks ?? 1.4));
  if (has('crossBench') && layout?.crossBench) kit.add(crossBench(mats, layout.crossBench));
  if (has('adjBench') && layout?.adjBench) kit.add(adjustableBench(mats, layout.adjBench));
  if (has('preacherBench') && layout?.preacher) kit.add(preacherBench(mats, layout.preacher));
  let machine: Group | undefined;
  if (has('latPulldown') && layout?.pulldown) { machine = latPulldownMachine(mats, layout.pulldown); kit.add(machine); }
  if (has('legPress') && layout?.legPress) { machine = legPressMachine(mats, layout.legPress); kit.add(machine); }
  if (has('cableColumn') && layout?.cable) { machine = cableColumn(mats, layout.cable); kit.add(machine); }
  if (has('rowStation') && layout?.row) { machine = rowStation(mats, layout.row); kit.add(machine); }
  if (has('crossover') && layout?.crossover) { machine = crossoverStation(mats, layout.crossover); kit.add(machine); }
  if (has('legMachine') && layout?.legMachine) { machine = legMachine(mats, layout.legMachine); kit.add(machine); }
  if (has('abWheel')) { machine = abWheel(mats); kit.add(machine); }
  if (has('medBall')) { machine = medicineBall(mats); kit.add(machine); }
  if (has('bike') && layout?.bike) { machine = stationaryBike(mats, layout.bike); kit.add(machine); }
  if (has('kettlebell')) { machine = kettlebell(mats); kit.add(machine); }
  if (has('rowingMachine') && layout?.erg) { machine = rowingMachine(mats, layout.erg); kit.add(machine); }
  if (has('treadmill') && layout?.treadmill) { machine = treadmill(mats, layout.treadmill); kit.add(machine); }
  if (has('jumpRope')) { machine = skippingRope(mats, ROPE.points); kit.add(machine); }
  if (has('barbell')) { bar = barbell(mats, has('barPad') ? BAR_PAD : undefined); kit.add(bar); }
  let ez: Group | undefined;
  if (has('ezBar')) { ez = ezBar(mats); kit.add(ez); }
  // As many dumbbells as the clip holds (two for most, one for one-arm work).
  const nBells = first.props.dumbbells?.length ?? 2;
  if (has('dumbbells') && layout?.dumbbell) for (let i = 0; i < nBells; i++) { const d = dumbbell(mats, layout.dumbbell); bells.push(d); kit.add(d); }

  // ── Floor: charcoal, a little lighter under the bench, fading into the background so there
  // is no visible edge; soft contact shadows on top. ──
  const floorGeo = new CircleGeometry(3.4, 96);
  const bgc = new Color(background), mid = new Color(palette.floor);
  const pos = floorGeo.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i)) / 3.4;
    const f = Math.max(0, Math.min(1, (r - 0.08) / 0.85));
    const c = mid.clone().lerp(bgc, f * f * (3 - 2 * f));
    cols.set([c.r, c.g, c.b], i * 3);
  }
  floorGeo.setAttribute('color', new BufferAttribute(cols, 3));
  const floorMat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const ground = new Mesh(floorGeo, floorMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -0.1;
  scene.add(ground);
  // A clip that travels: painted lines across the floor, moving back past the walker as the
  // camera goes with it; each fades with the floor into the background.
  const lines: Mesh[] = [];
  const floorAt = (x: number, z: number) => {
    const r = Math.hypot(x, z + 0.1) / 3.4;
    const f = Math.max(0, Math.min(1, (r - 0.08) / 0.85));
    return { c: mid.clone().lerp(bgc, f * f * (3 - 2 * f)), fade: 1 - f * f * (3 - 2 * f) };
  };
  const lineColour = mid.clone().lerp(new Color(bgL > 0.5 ? 0x000000 : 0xffffff), 0.2);
  const LINE = { half: 0.55, width: 0.025, segs: 22 };
  if (has('floorLines')) {
    for (let k = 0; k < 16; k++) {
      const geo = new PlaneGeometry(LINE.half * 2, LINE.width, LINE.segs, 1);
      geo.setAttribute('color', new BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3), 3));
      const line = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
      line.rotation.x = -Math.PI / 2;
      line.position.y = 0.0002;
      scene.add(line);
      lines.push(line);
    }
  }
  const placeLines = (props: PropState) => {
    if (!lines.length || !props.floor) return;
    const { travel, gap } = props.floor;
    const z0 = -gap * Math.floor(lines.length / 2) - (((travel % gap) + gap) % gap);
    lines.forEach((line, k) => {
      const z = z0 + k * gap;
      line.position.z = z;
      const pos = line.geometry.getAttribute('position'), col = line.geometry.getAttribute('color');
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v);
        const { c, fade } = floorAt(x, z);
        const end = Math.max(0, Math.min(1, (LINE.half - Math.abs(x)) / 0.12));
        const w = fade * end * (3 - 2 * end) * end;
        const out = c.lerp(lineColour, w);
        col.setXYZ(v, out.r, out.g, out.b);
      }
      col.needsUpdate = true;
    });
  };
  placeLines(first.props);
  const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ color: 0x000000, opacity: bgL > 0.5 ? 0.2 : 0.5 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.0005;
  floor.receiveShadow = true;
  scene.add(floor);

  // ── Camera: the clearest view for each angle, framed to keep everything in shot. ──
  const views = clipViews(model, clip);
  const camera = new PerspectiveCamera(clip.fov, clip.aspect, 0.1, 20);
  let now: { angle: CameraAngle; turn: ViewDirection } = { angle, turn: { azimuth: 0, elevation: 0 } };
  const place = () => {
    const c = cameraFor(views, clip, now.angle, camera.aspect, now.turn);
    camera.fov = c.fov;
    camera.position.set(...c.eye);
    camera.lookAt(...c.target);
    camera.updateProjectionMatrix();
    lightFrom((Math.atan2(c.eye[2] - c.target[2], c.eye[0] - c.target[0]) * 180) / Math.PI);
    // Some views draw the equipment nearest the camera see-through (see the clip's views).
    const dx = c.eye[0] - c.target[0], dist = Math.hypot(dx, c.eye[1] - c.target[1], c.eye[2] - c.target[2]);
    seeThrough(kit, clip.views[now.angle].seeThrough && Math.abs(dx) > 0.2 * dist ? Math.sign(dx) : 0);
  };
  const setCamera = (a: CameraAngle, turn: ViewDirection = { azimuth: 0, elevation: 0 }) => {
    if (a === now.angle && turn.azimuth === now.turn.azimuth && turn.elevation === now.turn.elevation) return;
    now = { angle: a, turn: { ...turn } };
    place();
  };
  place();

  const render = (t: number) => {
    const frame = prepared.sample(t);
    const pose = solveBody(model, frame.body);
    bones.forEach((b, i) => { b.matrix.fromArray(pose.matrices, i * 16); });
    if (bar && frame.props.bar) bar.position.copy(frame.props.bar);
    if (ez && frame.props.ez) placeEzBar(ez, frame.props.ez.at, frame.props.ez.w);
    machine?.userData.update(frame.props);
    placeLines(frame.props);
    frame.props.dumbbells?.forEach((d, i) => bells[i] && placeDumbbell(bells[i], d.at, d.axis));
    renderer.render(scene, camera);
  };

  return {
    render,
    resize: (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; place(); },
    setCamera,
    camera,
    setMuscles: (show) => { bodyMat.userData.show.value = show ? 1 : 0; },
    dispose: () => {
      geo.dispose();
      bodyMat.dispose();
      disposeGroup(kit);
      Object.values(mats).forEach((m) => m.dispose());
      floor.geometry.dispose();
      (floor.material as ShadowMaterial).dispose();
      floorGeo.dispose();
      floorMat.dispose();
      renderer.dispose();
    },
  };
}
