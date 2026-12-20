/**
 * The 3D stage for a clip: the skinned figure, the clip's equipment, lights, a
 * soft floor shadow and a fixed camera. The camera never moves during playback;
 * the viewer picks one of the clip's angles.
 *
 * Plain three.js, no React, so it runs the same on a phone (expo-gl) and on the web.
 */
import {
  Bone, BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh,
  NeutralToneMapping, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Skeleton, SkinnedMesh, VSMShadowMap,
  WebGLRenderer,
} from 'three';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';
import { bodyMaterial, maskOf, type Palette } from './bodyMaterial';
import { barbell, disposeGroup, flatBench, kitMaterials } from './equipment';
import { RACK } from './clips/benchPress';
import { solveBody } from './rig';
import type { CameraAngle, Clip } from './types';

export interface ClipMuscles { primary: Muscle[]; secondary: Muscle[] }

export interface ClipScene {
  /** Draws the loop at t (0–1). */
  render: (t: number) => void;
  resize: (width: number, height: number) => void;
  setCamera: (angle: CameraAngle) => void;
  setMuscles: (show: boolean) => void;
  dispose: () => void;
}

export function createClipScene(
  renderer: WebGLRenderer, model: HumanModel, clip: Clip, muscles: ClipMuscles, palette: Palette, background: string, angle: CameraAngle,
): ClipScene {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.setClearColor(new Color(background), 1);
  const prepared = clip.prepare(model);
  const scene = new Scene();

  // ── Lights: soft sky, a key from above the lifter's left, a fill and a rim from behind ──
  scene.add(new HemisphereLight(0xffffff, 0x2f3431, 1.05));
  const key = new DirectionalLight(0xffffff, 2.6);
  key.position.set(1.6, 3.2, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.blurSamples = 12;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.01;
  const sc = key.shadow.camera;
  sc.left = -1.4; sc.right = 1.4; sc.top = 1.4; sc.bottom = -1.4; sc.near = 0.5; sc.far = 7;
  scene.add(key, key.target);
  const fill = new DirectionalLight(0xffffff, 0.55);
  fill.position.set(-2, 1.4, 1.5);
  scene.add(fill);
  const rim = new DirectionalLight(0xffffff, 0.9);
  rim.position.set(-0.6, 2.2, -2.6);
  scene.add(rim);

  // ── Figure ──
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(model.positions, 3));
  geo.setAttribute('normal', new BufferAttribute(model.normals, 3));
  geo.setIndex(new BufferAttribute(model.index, 1));
  geo.setAttribute('skinIndex', new BufferAttribute(model.skinIndex, 4));
  geo.setAttribute('skinWeight', new BufferAttribute(model.skinWeight, 4, true));
  geo.setAttribute('aAo', new BufferAttribute(model.ao, 1, true));
  geo.setAttribute('aShorts', new BufferAttribute(model.shorts, 1, true));
  geo.setAttribute('aWork', new BufferAttribute(maskOf(model, muscles.primary), 1));
  geo.setAttribute('aHelp', new BufferAttribute(maskOf(model, muscles.secondary.filter((m) => !muscles.primary.includes(m))), 1));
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
  const first = prepared.sample(0);
  if (clip.equipment.includes('flatBench')) kit.add(flatBench(mats, (first.props.bar?.y ?? 1.1) - RACK.below));
  if (clip.equipment.includes('barbell')) { bar = barbell(mats); kit.add(bar); }

  const floor = new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ color: 0x000000, opacity: new Color(background).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? 0.16 : 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // ── Camera ──
  const camera = new PerspectiveCamera(30, clip.aspect, 0.1, 20);
  const setCamera = (a: CameraAngle) => {
    const c = clip.cameras[a];
    camera.fov = c.fov;
    camera.position.set(...c.eye);
    camera.lookAt(...c.target);
    camera.updateProjectionMatrix();
  };
  setCamera(angle);

  const render = (t: number) => {
    const frame = prepared.sample(t);
    const pose = solveBody(model, frame.body);
    bones.forEach((b, i) => { b.matrix.fromArray(pose.matrices, i * 16); });
    if (bar && frame.props.bar) bar.position.copy(frame.props.bar);
    renderer.render(scene, camera);
  };

  return {
    render,
    resize: (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); },
    setCamera,
    setMuscles: (show) => { bodyMat.userData.show.value = show ? 1 : 0; },
    dispose: () => {
      geo.dispose();
      bodyMat.dispose();
      disposeGroup(kit);
      Object.values(mats).forEach((m) => m.dispose());
      floor.geometry.dispose();
      (floor.material as ShadowMaterial).dispose();
      renderer.dispose();
    },
  };
}
