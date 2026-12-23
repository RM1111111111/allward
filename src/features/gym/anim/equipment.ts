/**
 * Gym equipment built to real sizes (metres), for the 3D demonstrations.
 *
 * Plain three.js solids with polished steel, powder-coated frame, rubber plate
 * and matte upholstery finishes; no imported art. Each builder returns a Group positioned in world space.
 */
import {
  BufferAttribute,
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DataTexture, ExtrudeGeometry, Group, LatheGeometry, LinearFilter, Material,
  Matrix4, Mesh, MeshMatcapMaterial, SphereGeometry, MeshStandardMaterial, Quaternion, RGBAFormat, Shape, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from 'three';
import { BAR, PAD, RACK } from './clips/benchPress';
import { EZ, EZ_LINE } from './clips/ezBar';
import { cablePulley } from './clips/cableRope';
import { AB_WHEEL } from './clips/abWheel';
import { MED_BALL } from './clips/russianTwist';
import { KB } from './clips/kettlebellSwing';
import { HANDLE as ROPE_HANDLE } from './clips/jumpRope';
import type { KitLayout, PropState } from './types';
import { SADDLE, SADDLE_THICK, saddleOutline } from './saddle';
import { CRANK } from './clips/stationaryBike';
import { ALONG, HANDLE_AXIS, PLATE_UP, plateAt, SEAT_ALONG, SEAT_UP, TRUNK_OUT, TRUNK_UP } from './clips/legPress';

export interface KitColours { steel: string; frame: string; plate: string; pad: string; rubber: string }

/**
 * A studio reflection for polished steel, drawn in code (no image files): a dark
 * room with a large soft light overhead, a strip light to one side and a faint
 * floor bounce. Used as a matcap, so chrome reads as chrome on every device
 * without an environment map.
 */
let matcapTex: DataTexture | undefined;
export function studioMatcap(): DataTexture {
  if (matcapTex) return matcapTex;
  const N = 128, data = new Uint8Array(N * N * 4);
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const nx = ((i + 0.5) / N) * 2 - 1, ny = ((j + 0.5) / N) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const nz = Math.sqrt(Math.max(0, 1 - r2));
      // Reflected view ray for a camera looking down −z.
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
      let v = 0.07 + 0.05 * sm(-0.2, 0.6, ry);                       // dark room, lighter above
      v += 0.95 * sm(0.55, 0.8, ry) * sm(-0.9, -0.2, -Math.abs(rx)); // soft box overhead
      v += 0.55 * sm(0.72, 0.9, rx) * sm(-0.6, 0.1, ry);             // strip light, right
      v += 0.22 * sm(0.75, 0.95, -rx) * sm(-0.2, 0.5, ry);           // dimmer strip, left
      v += 0.1 * sm(-0.2, -0.75, ry);                                 // floor bounce
      v += 0.08 * sm(0.4, 1, rz);                                     // facing the camera
      const c = Math.min(1, v), k = (j * N + i) * 4;
      // A faint cool tint, as polished steel has.
      data[k] = Math.round(255 * Math.pow(c * 0.97, 1 / 2.2));
      data[k + 1] = Math.round(255 * Math.pow(c * 0.99, 1 / 2.2));
      data[k + 2] = Math.round(255 * Math.pow(c, 1 / 2.2));
      data[k + 3] = 255;
    }
  }
  matcapTex = new DataTexture(data, N, N, RGBAFormat);
  matcapTex.colorSpace = SRGBColorSpace;
  matcapTex.magFilter = LinearFilter;
  matcapTex.minFilter = LinearFilter;
  matcapTex.needsUpdate = true;
  return matcapTex;
}

export function kitMaterials(c: KitColours) {
  return {
    // Polished bar and sleeves; brushed (darker) steel for hooks and plate hubs.
    steel: new MeshMatcapMaterial({ color: new Color(c.steel), matcap: studioMatcap() }),
    brushed: new MeshMatcapMaterial({ color: new Color(c.steel).multiplyScalar(0.62), matcap: studioMatcap() }),
    // Powder-coated frame, rubber bumper plates, matte upholstery.
    frame: new MeshStandardMaterial({ color: new Color(c.frame), roughness: 0.62, metalness: 0.2 }),
    // The plates' rubber has a soft sheen, so the lights pick out their rim and face against a
    // dark background; the rim and a moulded ring are a touch lighter (vertex colours).
    plate: new MeshStandardMaterial({ color: new Color(c.plate), roughness: 0.58, metalness: 0 }),
    plateMoulded: new MeshStandardMaterial({ color: new Color(c.plate), roughness: 0.58, metalness: 0, vertexColors: true }),
    // Vinyl upholstery: matte but with enough sheen for its edges to catch the light.
    pad: new MeshStandardMaterial({ color: new Color(c.pad), roughness: 0.6, metalness: 0 }),
    rubber: new MeshStandardMaterial({ color: new Color(c.rubber), roughness: 0.92, metalness: 0 }),
  };
}
export type KitMaterials = ReturnType<typeof kitMaterials>;

const shadowed = <T extends Mesh>(m: T): T => { m.castShadow = true; m.receiveShadow = true; return m; };

/** A cylinder lying along x, from x0 to x1. */
function xCyl(mat: Material, r: number, x0: number, x1: number, seg = 32): Mesh {
  const m = new Mesh(new CylinderGeometry(r, r, Math.abs(x1 - x0), seg), mat);
  m.rotation.z = Math.PI / 2;
  m.position.x = (x0 + x1) / 2;
  return shadowed(m);
}

/** A steel box tube (square section `s`) between two points along one axis. */
function tube(mat: Material, sx: number, sy: number, sz: number, x: number, y: number, z: number): Mesh {
  const m = new Mesh(new BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  return shadowed(m);
}

/**
 * A 20 kg-style plate: 450 mm across, a raised rim, a recessed face and a steel hub.
 * Built as a lathe profile turned about x.
 */
function plateGeometry(R = BAR.plateR, t = 0.045): BufferGeometry {
  const hub = 0.026, k0 = R / BAR.plateR;
  // A moulded ring on each face (a shallow raised band, as plates carry their weight marking).
  const ring = (k: number) => [[0.15 * k0, k * t * 0.3], [0.153 * k0, k * t * 0.36], [0.19 * k0, k * t * 0.36], [0.193 * k0, k * t * 0.3]];
  const pts = [
    [hub, -t / 2], [0.07, -t / 2], [0.075, -t * 0.3], ...ring(-1), [R - 0.03, -t * 0.3], [R - 0.022, -t / 2], [R - 0.004, -t / 2],
    [R, -t / 2 + 0.004], [R, t / 2 - 0.004], [R - 0.004, t / 2], [R - 0.022, t / 2], [R - 0.03, t * 0.3], ...ring(1).reverse(), [0.075, t * 0.3],
    [0.07, t / 2], [hub, t / 2],
  ].map(([r, y]) => new Vector2(r, y));
  const g = new LatheGeometry(pts, 64);
  g.rotateZ(Math.PI / 2);
  // Shade by radius: the outer rim and the moulded ring a little lighter than the face.
  const pos = g.getAttribute('position'), col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getY(i), pos.getZ(i)), x = Math.abs(pos.getX(i));
    const k = r > R - 0.024 ? 1.55 : r > 0.149 * k0 && r < 0.194 * k0 && x > t * 0.33 ? 1.3 : r < 0.072 ? 1.15 : 1;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new BufferAttribute(col, 3));
  return g;
}

/**
 * Olympic barbell with one plate and a collar on each side, centred at the origin along x.
 * The plate, hub and collar on each side are tagged `userData.side` (±1) so a view can
 * draw the near ones see-through.
 */
export function barbell(m: KitMaterials, pad?: { r: number; half: number }): Group {
  const g = new Group();
  g.add(xCyl(m.steel, BAR.r, -BAR.collar, BAR.collar, 24));
  // A foam bar pad (as for hip thrusts): a soft sleeve round the middle of the bar, its ends rounded.
  if (pad) {
    const e = 0.012;
    g.add(xCyl(m.pad, pad.r, -pad.half + e, pad.half - e, 40));
    for (const s of [-1, 1]) g.add(xCyl(m.pad, pad.r - e * 0.6, s * (pad.half - e), s * pad.half, 40));
  }
  const plate = plateGeometry();
  for (const s of [-1, 1]) {
    const c0 = s * BAR.collar;
    const inner = xCyl(m.steel, 0.038, c0, c0 + s * 0.03);              // inner collar
    const sleeve = xCyl(m.steel, BAR.sleeveR, c0 + s * 0.03, s * BAR.half); // sleeve
    for (const o of [inner, sleeve]) { o.userData.side = s; g.add(o); }
    const p = shadowed(new Mesh(plate, m.plateMoulded));
    p.position.x = c0 + s * (0.03 + 0.0235);
    // Steel hub insert in the plate's centre, then the clamp collar.
    const hub = xCyl(m.brushed, 0.05, c0 + s * 0.028, c0 + s * 0.079, 32);
    const clamp = xCyl(m.rubber, 0.04, c0 + s * 0.077, c0 + s * 0.105);
    for (const o of [p, hub, clamp]) { o.userData.side = s; g.add(o); }
  }
  return g;
}

/** A steel rod of radius `r` from a to b. */
function rod(mat: Material, r: number, a: Vector3, b: Vector3, seg = 20): Mesh {
  const d = b.clone().sub(a);
  const m = new Mesh(new CylinderGeometry(r, r, d.length(), seg), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
  return shadowed(m);
}

/**
 * An EZ curl bar along x, centred at the origin, its bends rising towards local +z (see
 * clips/ezBar.ts): the bent shaft (with a small ball at each bend so the joins are smooth),
 * collars, sleeves and a small plate on each side.
 */
export function ezBar(m: KitMaterials): Group {
  const g = new Group();
  const plate = plateGeometry(EZ.plateR, EZ.plateT);
  for (const s of [-1, 1]) {
    for (let i = 0; i + 1 < EZ_LINE.length; i++) {
      const [x0, w0] = EZ_LINE[i], [x1, w1] = EZ_LINE[i + 1];
      g.add(rod(m.steel, EZ.r, new Vector3(s * x0, 0, w0), new Vector3(s * x1, 0, w1)));
      if (i > 0) {
        const ball = shadowed(new Mesh(new SphereGeometry(EZ.r, 16, 12), m.steel));
        ball.position.set(s * x0, 0, w0);
        g.add(ball);
      }
    }
    const c0 = s * EZ.collar;
    const p = shadowed(new Mesh(plate, m.plateMoulded));
    p.position.x = c0 + s * (0.025 + EZ.plateT / 2 + 0.002);
    // Collar, sleeve, plate and clamp: tagged by side, so a view can draw the near ones see-through.
    for (const o of [
      xCyl(m.steel, 0.034, c0, c0 + s * 0.025), xCyl(m.steel, EZ.sleeveR, c0 + s * 0.025, s * EZ.half), p,
      xCyl(m.rubber, 0.036, c0 + s * (0.03 + EZ.plateT), c0 + s * (0.055 + EZ.plateT)),
    ]) { o.userData.side = s; g.add(o); }
  }
  return g;
}

/** Places an EZ bar (built along x, bends towards local +z) with its middle at `at` and its bends towards `w`. */
export function placeEzBar(g: Group, at: Vector3, w: Vector3) {
  g.position.copy(at);
  g.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.atan2(-w.y, w.z));
}

/** An upholstered pad: a rounded slab, `w` wide, `len` long (along z), `h` thick, its base at y = 0. */
function pad(mat: Material, w: number, len: number, h: number, r = 0.025, bevel = 0.012): Mesh {
  const s = new Shape();
  s.moveTo(-w / 2 + r, 0);
  s.lineTo(w / 2 - r, 0); s.quadraticCurveTo(w / 2, 0, w / 2, r);
  s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2, h, w / 2 - r, h);
  s.lineTo(-w / 2 + r, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
  s.lineTo(-w / 2, r); s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
  const geo = new ExtrudeGeometry(s, { depth: len - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 });
  geo.translate(0, 0, -(len - bevel * 2) / 2);
  return shadowed(new Mesh(geo, mat));
}

/**
 * Flat bench with rack uprights at the head end (−z): pad, steel frame, a T-foot at
 * the foot end, and J-hooks on the uprights at `hookY`.
 */
export function flatBench(m: KitMaterials, hookY: number): Group {
  const g = new Group();
  const zc = (PAD.z0 + PAD.z1) / 2, len = PAD.z1 - PAD.z0;
  const p = pad(m.pad, PAD.width, len, PAD.thick);
  p.position.set(0, PAD.top - PAD.thick, zc);
  g.add(p);
  const s = 0.06; // frame tube
  const beamY = PAD.top - PAD.thick - 0.03 - s / 2;
  g.add(tube(m.frame, 0.16, 0.03, len - 0.1, 0, PAD.top - PAD.thick - 0.015, zc)); // pad board
  g.add(tube(m.frame, s, s, len - 0.15, 0, beamY, zc));                               // main beam
  // Foot end: a post down to a cross-foot with rubber caps.
  const fz = PAD.z1 - 0.12;
  g.add(tube(m.frame, s, beamY, s, 0, beamY / 2, fz));
  g.add(tube(m.frame, 0.5, 0.05, 0.07, 0, 0.025, fz));
  for (const x of [-0.25, 0.25]) g.add(tube(m.rubber, 0.05, 0.012, 0.08, x, 0.006, fz));
  // Head end: post to the rack base.
  const hz = PAD.z0 + 0.1;
  g.add(tube(m.frame, s, beamY, s, 0, beamY / 2, hz));
  g.add(tube(m.frame, s, s, Math.abs(RACK.z - hz) + s, 0, beamY, (hz + RACK.z) / 2));
  // Rack: two uprights on a cross base, each with a J-hook facing the lifter.
  const top = hookY + 0.16;
  g.add(tube(m.frame, RACK.x * 2 + 0.2, 0.06, 0.08, 0, 0.03, RACK.z));
  g.add(tube(m.frame, RACK.x * 2, s, s, 0, beamY, RACK.z));
  for (const sx of [-1, 1]) {
    const x = sx * RACK.x;
    const before = g.children.length;
    g.add(tube(m.frame, s, top, s, x, top / 2, RACK.z));
    // Peg holes down the front of the upright.
    for (let y = 0.7; y < top - 0.05; y += 0.075) {
      const hole = new Mesh(new CylinderGeometry(0.008, 0.008, 0.004, 12), m.rubber);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(x, y, RACK.z + s / 2 + 0.001);
      g.add(hole);
    }
    // J-hook: a plate bolted to the upright with a lip in front.
    g.add(tube(m.brushed, 0.07, 0.11, 0.012, x, hookY + 0.02, RACK.z + s / 2 + 0.006));
    g.add(tube(m.brushed, 0.07, 0.012, 0.075, x, hookY - 0.03, RACK.z + s / 2 + 0.04));
    g.add(tube(m.brushed, 0.07, 0.045, 0.012, x, hookY - 0.012, RACK.z + s / 2 + 0.075));
    g.add(tube(m.rubber, 0.05, 0.04, 0.05, x, 0.02, RACK.z));
    for (const o of g.children.slice(before)) o.userData.side = sx;
  }
  return g;
}

/** An exercise mat: thin dense rubber with rounded corners, lying on the floor. */
export function exerciseMat(m: KitMaterials, l: NonNullable<KitLayout['mat']>): Group {
  const g = new Group();
  const p = pad(m.rubber, l.width, l.z1 - l.z0, l.thick, l.thick * 0.4, 0.003);
  p.position.set(0, 0, (l.z0 + l.z1) / 2);
  p.castShadow = false;
  g.add(p);
  return g;
}

/** A soft plyo box: a firm foam block with rounded edges and a grippy top panel. */
export function plyoBox(m: KitMaterials, l: NonNullable<KitLayout['box']>): Group {
  const g = new Group();
  const body = pad(m.pad, l.width, l.depth, l.top - 0.012, 0.03, 0.012);
  body.position.set(l.x ?? 0, 0, l.z);
  const top = pad(m.rubber, l.width - 0.04, l.depth - 0.04, 0.012, 0.005, 0.004);
  top.position.set(l.x ?? 0, l.top - 0.012, l.z);
  g.add(body, top);
  return g;
}

/**
 * A plain flat bench, as used for dumbbell work: a padded top on a steel beam, with an upright
 * and a cross-foot at each end (rubber caps on the floor).
 */
export function utilityBench(m: KitMaterials, l: NonNullable<KitLayout['bench']>): Group {
  const g = new Group();
  const zc = (l.z0 + l.z1) / 2, len = l.z1 - l.z0;
  const thick = 0.08;
  const p = pad(m.pad, l.width, len, thick);
  p.position.set(l.x, l.top - thick, zc);
  g.add(p);
  const s = 0.06;
  const beamY = l.top - thick - 0.03 - s / 2;
  g.add(tube(m.frame, l.width - 0.13, 0.03, len - 0.1, l.x, l.top - thick - 0.015, zc));
  g.add(tube(m.frame, s, s, len - 0.15, l.x, beamY, zc));
  for (const z of [l.z0 + 0.12, l.z1 - 0.12]) {
    g.add(tube(m.frame, s, beamY, s, l.x, beamY / 2, z));
    g.add(tube(m.frame, 0.46, 0.05, 0.07, l.x, 0.025, z));
    for (const x of [-0.22, 0.22]) g.add(tube(m.rubber, 0.05, 0.012, 0.08, l.x + x, 0.006, z));
  }
  return g;
}

/**
 * An adjustable bench: a seat from the hinge forward and a back pad rising from the hinge
 * towards the head end at the set angle, on a steel spine with a cross-foot at each end and a
 * ladder strut propping the back pad. With `rack`, two uprights behind it carry J-hooks (as for
 * the incline barbell press); they are tagged by side for see-through views.
 */
export function adjustableBench(m: KitMaterials, l: NonNullable<KitLayout['adjBench']>): Group {
  const g = new Group();
  const s = 0.06;
  // Seat.
  const seat = pad(m.pad, l.width, l.seatLen, l.thick);
  seat.position.set(0, l.seatTop - l.thick, l.hingeZ + l.seatLen / 2 + 0.01);
  g.add(seat);
  // Back pad: built flat along z, then turned up about the hinge.
  const backG = new Group();
  const back = pad(m.pad, l.width, l.backLen, l.thick);
  back.position.set(0, -l.thick, -l.backLen / 2 - 0.01);
  backG.add(back);
  backG.add(tube(m.frame, l.width - 0.13, 0.03, l.backLen - 0.1, 0, -l.thick - 0.015, -l.backLen / 2));
  backG.position.set(0, l.seatTop, l.hingeZ);
  backG.rotation.x = l.angle;
  g.add(backG);
  // The spine along the floor, from behind the back pad's foot to past the seat.
  const z0 = l.hingeZ - Math.cos(l.angle) * l.backLen * 0.75 - 0.15, z1 = l.hingeZ + l.seatLen + 0.05;
  g.add(tube(m.frame, s, s, z1 - z0, 0, s / 2 + 0.05, (z0 + z1) / 2));
  for (const z of [z0 + 0.04, z1 - 0.04]) {
    g.add(tube(m.frame, 0.5, 0.05, 0.07, 0, 0.025, z));
    for (const x of [-0.24, 0.24]) g.add(tube(m.rubber, 0.05, 0.012, 0.08, x, 0.006, z));
  }
  // Seat post and board.
  const seatBase = l.seatTop - l.thick - 0.03;
  g.add(tube(m.frame, s, seatBase - 0.08, s, 0, (seatBase + 0.08) / 2, l.hingeZ + l.seatLen / 2));
  g.add(tube(m.frame, l.width - 0.13, 0.03, l.seatLen - 0.06, 0, seatBase + 0.015, l.hingeZ + l.seatLen / 2));
  // Ladder strut: from the spine up to the back pad's underside, part way up.
  const u = l.backLen * 0.55;
  const top = new Vector3(0, l.seatTop + Math.sin(l.angle) * u - Math.cos(l.angle) * (l.thick + 0.03), l.hingeZ - Math.cos(l.angle) * u - Math.sin(l.angle) * (l.thick + 0.03));
  const foot = new Vector3(0, 0.1, Math.min(top.z, l.hingeZ - 0.12));
  if (top.y - foot.y > 0.05) g.add(rod(m.frame, 0.024, foot, top));
  if (l.rack) {
    const r = l.rack, hz = r.z, topY = r.hookY + 0.18;
    g.add(tube(m.frame, r.x * 2 + 0.2, 0.06, 0.09, 0, 0.03, hz));
    g.add(tube(m.frame, s, s, Math.abs(z0 - hz) + s, 0, s / 2 + 0.05, (z0 + hz) / 2));
    for (const sx of [-1, 1]) {
      const x = sx * r.x, before = g.children.length;
      g.add(tube(m.frame, s, topY, s, x, topY / 2, hz));
      g.add(tube(m.brushed, 0.07, 0.11, 0.012, x, r.hookY + 0.02, hz + s / 2 + 0.006));
      g.add(tube(m.brushed, 0.07, 0.012, 0.075, x, r.hookY - 0.03, hz + s / 2 + 0.04));
      g.add(tube(m.brushed, 0.07, 0.045, 0.012, x, r.hookY - 0.012, hz + s / 2 + 0.075));
      for (const o of g.children.slice(before)) o.userData.side = sx;
    }
  }
  return g;
}

/**
 * A preacher bench: a small round-cornered seat on a post, and in front of it the sloping arm
 * pad on a frame whose legs splay to the floor. The pad is built flat and turned to its slope.
 */
export function preacherBench(m: KitMaterials, l: NonNullable<KitLayout['preacher']>): Group {
  const g = new Group();
  const seat = pad(m.pad, 0.34, 0.3, 0.07);
  seat.position.set(0, l.seatTop - 0.07, l.seatZ);
  g.add(seat);
  g.add(tube(m.frame, 0.06, l.seatTop - 0.1, 0.06, 0, (l.seatTop - 0.07) / 2, l.seatZ));
  g.add(tube(m.frame, 0.46, 0.05, 0.07, 0, 0.025, l.seatZ));
  // The arm pad: its top surface from the top edge, down and forward along the slope.
  const padG = new Group();
  const armPad = pad(m.pad, l.width, l.len, l.thick, 0.03, 0.014);
  // Built lying along z with its top at y = 0: from z = 0 (top edge) to z = len.
  armPad.position.set(0, -l.thick, l.len / 2);
  padG.add(armPad);
  padG.add(tube(m.frame, l.width - 0.1, 0.025, l.len - 0.06, 0, -l.thick - 0.0125, l.len / 2));
  padG.position.set(0, l.top[0], l.top[1]);
  // Turn the pad from lying flat (along +z) to sloping down at `angle` from vertical.
  padG.rotation.x = Math.PI / 2 - l.angle;
  g.add(padG);
  // Frame: a post from under the middle of the pad to a floor foot, joined to the seat post.
  const mid = new Vector3(0, l.top[0] - Math.cos(l.angle) * l.len * 0.5, l.top[1] + Math.sin(l.angle) * l.len * 0.5);
  const under = mid.clone().addScaledVector(new Vector3(0, Math.sin(l.angle), Math.cos(l.angle)), -(l.thick + 0.03));
  const footZ = under.z + 0.05;
  g.add(rod(m.frame, 0.03, new Vector3(0, 0.06, footZ), under));
  g.add(tube(m.frame, 0.5, 0.05, 0.07, 0, 0.025, footZ));
  g.add(tube(m.frame, 0.06, 0.06, footZ - l.seatZ, 0, 0.08, (footZ + l.seatZ) / 2));
  for (const z of [l.seatZ, footZ]) for (const x of [-0.22, 0.22]) g.add(tube(m.rubber, 0.05, 0.012, 0.08, x, 0.006, z));
  return g;
}

/** The same bench turned across the lifter (its pad along x), as for hip thrusts against its long edge. */
export function crossBench(m: KitMaterials, l: NonNullable<KitLayout['crossBench']>): Group {
  const g = new Group();
  g.add(utilityBench(m, { x: 0, z0: -l.length / 2, z1: l.length / 2, top: l.top, width: l.depth }));
  g.rotation.y = Math.PI / 2;
  g.position.z = l.z;
  return g;
}

/**
 * A hex dumbbell lying along its local x, centred on the middle of the handle: a knurled
 * steel handle between two rubber hexagonal heads with steel end caps.
 */
export function dumbbell(m: KitMaterials, l: NonNullable<KitLayout['dumbbell']>): Group {
  const g = new Group();
  const h = l.handle / 2;
  g.add(xCyl(m.steel, 0.0165, -h - 0.01, h + 0.01, 20));
  for (const s of [-1, 1]) {
    const head = xCyl(m.plate, l.headR, s * h, s * (h + l.headW), 6);
    head.rotation.x = Math.PI / 6; // a flat face down, as a hex dumbbell rests
    g.add(head);
    g.add(xCyl(m.brushed, 0.028, s * (h + l.headW), s * (h + l.headW + 0.006), 20));
    g.add(xCyl(m.brushed, 0.024, s * (h - 0.004), s * h, 20));
  }
  return g;
}

/** Turns a dumbbell (built along x) to lie along `axis`, centred at `at`. */
export function placeDumbbell(g: Group, at: Vector3, axis: Vector3) {
  g.position.copy(at);
  g.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), axis.clone().normalize()));
}

/**
 * Squat stands in front of the lifter (who has walked the bar back out of them): two
 * uprights on floor bases, J-hooks facing the lifter at `hookY`, and safety arms reaching
 * back under the bar's path at `l.safety`. Each side is tagged for see-through views.
 */
export function squatStands(m: KitMaterials, l: NonNullable<KitLayout['stands']>, hookY: number): Group {
  const g = new Group();
  const s = 0.07, top = hookY + 0.28;
  for (const sx of [-1, 1]) {
    const x = sx * l.x, before = g.children.length;
    g.add(tube(m.frame, s, top, s, x, top / 2, l.z));                     // upright
    g.add(tube(m.frame, 0.09, 0.05, 0.62, x, 0.025, l.z + 0.04));          // floor base
    for (const dz of [-0.26, 0.32]) g.add(tube(m.rubber, 0.08, 0.01, 0.05, x, 0.005, l.z + dz));
    for (let y = 0.45; y < top - 0.05; y += 0.065) {                       // holes down the face
      const hole = new Mesh(new CylinderGeometry(0.009, 0.009, 0.004, 12), m.rubber);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(x, y, l.z - s / 2 - 0.001);
      g.add(hole);
    }
    // J-hook: a plate on the face with a cradle and a lip, facing the lifter (−z).
    g.add(tube(m.brushed, 0.08, 0.12, 0.012, x, hookY + 0.02, l.z - s / 2 - 0.006));
    g.add(tube(m.brushed, 0.08, 0.012, 0.075, x, hookY - 0.03, l.z - s / 2 - 0.04));
    g.add(tube(m.brushed, 0.08, 0.045, 0.012, x, hookY - 0.012, l.z - s / 2 - 0.075));
    // Safety arm: a steel tube with a rubber strip on top, back under the bar's path.
    const len = l.z - l.safetyZ;
    g.add(tube(m.frame, 0.05, 0.05, len, x, l.safety - 0.025, l.z - len / 2));
    g.add(tube(m.rubber, 0.044, 0.008, len - 0.04, x, l.safety + 0.004, l.z - len / 2 - 0.02));
    for (const o of g.children.slice(before)) o.userData.side = sx;
  }
  return g;
}

/**
 * A free-standing pull-up station: a knurled steel bar between two powder-coated uprights,
 * each on a long floor foot (front to back) with rubber caps, and a short brace from the foot
 * to the upright. Each side is tagged for see-through views.
 */
export function pullUpStation(m: KitMaterials, l: NonNullable<KitLayout['pullUpBar']>): Group {
  const g = new Group();
  const bar = xCyl(m.steel, l.r, -l.half - 0.04, l.half + 0.04, 24);
  bar.position.y = l.y;
  bar.position.z = l.z;
  g.add(bar);
  const s = 0.07, top = l.y + 0.09;
  for (const sx of [-1, 1]) {
    const x = sx * (l.half + 0.04 + s / 2), before = g.children.length;
    g.add(tube(m.frame, s, top, s, x, top / 2, l.z));                       // upright
    g.add(tube(m.brushed, s + 0.012, 0.06, s + 0.012, x, l.y, l.z));         // bar clamp
    g.add(tube(m.frame, 0.08, 0.05, 1.1, x, 0.025, l.z));                    // floor foot
    for (const dz of [-0.5, 0.5]) g.add(tube(m.rubber, 0.09, 0.012, 0.06, x, 0.006, l.z + dz));
    for (const dz of [-1, 1]) {                                              // braces
      const b = tube(m.frame, 0.04, 0.5, 0.04, x, 0.22, l.z + dz * 0.17);
      b.rotation.x = -dz * 0.76;
      g.add(b);
    }
    for (const o of g.children.slice(before)) o.userData.side = sx;
  }
  return g;
}

/**
 * A free-standing dip station: two parallel steel bars running front to back with rubber grips,
 * each held up by an upright at either end on a floor rail, the two sides joined low at the
 * front. Each side is tagged for see-through views.
 */
export function dipStation(m: KitMaterials, l: NonNullable<KitLayout['dipStation']>): Group {
  const g = new Group();
  const s = 0.06;
  for (const sx of [-1, 1]) {
    const x = sx * l.half, before = g.children.length;
    const bar = new Mesh(new CylinderGeometry(l.r, l.r, l.len, 24), m.steel);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(x, l.y, l.z);
    g.add(shadowed(bar));
    const grip = new Mesh(new CylinderGeometry(l.r + 0.005, l.r + 0.005, 0.3, 24), m.rubber);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(x, l.y, l.z);
    g.add(shadowed(grip));
    for (const dz of [-1, 1]) {
      const z = l.z + dz * (l.len / 2 - s / 2);
      g.add(tube(m.frame, s, l.y - l.r, s, x + sx * 0.02, (l.y - l.r) / 2, z));     // upright
      g.add(tube(m.brushed, s + 0.012, 0.05, s + 0.012, x + sx * 0.02, l.y - 0.03, z)); // collar under the bar
    }
    g.add(tube(m.frame, 0.08, 0.05, l.len + 0.2, x + sx * 0.02, 0.025, l.z));            // floor rail
    for (const dz of [-1, 1]) g.add(tube(m.rubber, 0.09, 0.012, 0.06, x + sx * 0.02, 0.006, l.z + dz * (l.len / 2 + 0.05)));
    for (const o of g.children.slice(before)) o.userData.side = sx;
  }
  // The low cross brace at the front.
  g.add(tube(m.frame, l.half * 2 + 0.04, 0.05, 0.05, 0, 0.16, l.z + l.len / 2 - s / 2));
  return g;
}

/** A thin cable (unit length along y) stretched between two points each frame. */
function cable(mat: Material): Mesh {
  const m = new Mesh(new CylinderGeometry(0.0035, 0.0035, 1, 8), mat);
  m.castShadow = true;
  return m;
}
const UP = new Vector3(0, 1, 0);
function stretch(c: Mesh, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a), len = d.length();
  c.position.copy(a).addScaledVector(d, 0.5);
  c.scale.set(1, Math.max(len, 1e-4), 1);
  c.quaternion.setFromUnitVectors(UP, d.normalize());
}

/** A pulley wheel turning about x: a steel disc with a groove, in a pair of side plates. */
function pulleyWheel(m: KitMaterials, r: number): Group {
  const g = new Group();
  g.add(xCyl(m.brushed, r, -0.012, 0.012, 28));
  g.add(xCyl(m.steel, r * 0.35, -0.022, 0.022, 16));
  for (const s of [-1, 1]) g.add(tube(m.frame, 0.006, r * 2.3, r * 2.3, s * 0.02, 0, 0));
  return g;
}

/**
 * A lat pulldown bar along x, centred on the middle of its straight part: a steel shaft, the
 * ends angled down with rubber grips, a swivel clip on top for the cable.
 */
export function latBar(m: KitMaterials, b: NonNullable<KitLayout['pulldown']>['bar']): Group {
  const g = new Group();
  g.add(xCyl(m.steel, b.r, -b.straight, b.straight, 20));
  const len = Math.hypot(b.end - b.straight, b.drop), ang = Math.atan2(b.drop, b.end - b.straight);
  for (const s of [-1, 1]) {
    const end = new Group();
    end.position.x = s * b.straight;
    end.rotation.z = s * -ang;
    const shaft = xCyl(m.steel, b.r, 0, s * len, 16);
    const grip = xCyl(m.rubber, b.r + 0.006, s * 0.02, s * (len - 0.005), 20);
    end.add(shaft, grip);
    g.add(end);
  }
  // Swivel clip and ring where the cable hooks on.
  g.add(tube(m.brushed, 0.03, 0.028, 0.02, 0, b.r + 0.012, 0));
  const ring = new Mesh(new CylinderGeometry(0.012, 0.012, 0.03, 12), m.brushed);
  ring.position.y = b.r + 0.04;
  g.add(shadowed(ring));
  return g;
}

/**
 * A lat pulldown machine, built to suit the figure: a padded seat on a post, a knee roller on
 * an arm, the column in front with a boom over the lifter carrying the top pulley, a guided
 * weight stack in front of the column, the lat bar, and the cable. `update(bar)` moves the bar
 * (its centre), stretches the cable to it, and lifts the stack by half as much as the bar came
 * down (the cable runs 2:1, as on most pulldown stations).
 */
export function latPulldownMachine(m: KitMaterials, l: NonNullable<KitLayout['pulldown']>): Group {
  const g = new Group();
  const s = 0.08; // column and beam section
  // Seat: cushion on a post, the post on a floor beam running forward to the column.
  const cushion = pad(m.pad, 0.42, 0.38, 0.08, 0.03, 0.012);
  cushion.position.set(0, l.seatTop - 0.08 - 0.012, l.seatZ);
  g.add(cushion);
  const seatBase = l.seatTop - 0.1 - 0.012;
  g.add(tube(m.frame, 0.3, 0.025, 0.3, 0, seatBase + 0.012, l.seatZ));
  g.add(tube(m.frame, 0.06, seatBase, 0.06, 0, seatBase / 2, l.seatZ));
  const rear = l.seatZ - 0.25;
  g.add(tube(m.frame, s, 0.06, l.stackZ + 0.12 - rear, 0, 0.03, (rear + l.stackZ + 0.12) / 2));
  g.add(tube(m.frame, 0.56, 0.05, 0.08, 0, 0.025, rear));
  g.add(tube(m.frame, 0.6, 0.05, 0.08, 0, 0.025, l.stackZ + 0.1));
  for (const x of [-0.26, 0.26]) for (const z of [rear, l.stackZ + 0.1]) g.add(tube(m.rubber, 0.06, 0.012, 0.09, x, 0.006, z));
  // Column, with the boom reaching back over the lifter to the top pulley.
  const topY = l.pulleyY + 0.07;
  g.add(tube(m.frame, s, topY, s, 0, topY / 2, l.columnZ));
  g.add(tube(m.frame, s, s, l.columnZ - l.barZ + s, 0, topY, (l.columnZ + l.barZ) / 2));
  // Knee roller: an arm from the column to over the thighs, a cross shaft and two rollers.
  const R = l.roller;
  g.add(tube(m.frame, 0.05, 0.05, l.columnZ - l.rollerZ, 0, l.rollerY + R.r * 0.2, (l.columnZ + l.rollerZ) / 2));
  g.add(tube(m.frame, 0.05, l.rollerY + R.r * 0.2 - seatBase, 0.05, 0, (l.rollerY + R.r * 0.2 + seatBase) / 2, l.columnZ - s / 2 - 0.03));
  const shaft = xCyl(m.steel, 0.012, -(R.gap + 2 * R.half), R.gap + 2 * R.half, 12);
  shaft.position.y = l.rollerY;
  shaft.position.z = l.rollerZ;
  g.add(shaft);
  for (const sx of [-1, 1]) {
    const roll = xCyl(m.pad, R.r, sx * R.gap, sx * (R.gap + 2 * R.half), 32);
    roll.position.y = l.rollerY;
    roll.position.z = l.rollerZ;
    g.add(roll);
  }
  // Pulleys: over the bar, and at the top of the column (front), the cable running along the boom.
  const p1 = new Vector3(0, l.pulleyY, l.barZ), p2 = new Vector3(0, l.pulleyY, l.stackZ - l.pulleyR);
  for (const at of [p1, p2]) { const w = pulleyWheel(m, l.pulleyR); w.position.copy(at); g.add(w); }
  const run = cable(m.rubber);
  stretch(run, p1.clone().setY(l.pulleyY + l.pulleyR), p2.clone().setY(l.pulleyY + l.pulleyR));
  g.add(run);
  // Weight stack: guide rods, a stack of plates, and a top plate with the selector rod.
  const plateH = 0.045, n = 14, stackBase = 0.07;
  const rodTop = 1.22;
  for (const x of [-0.13, 0.13]) {
    const rod = new Mesh(new CylinderGeometry(0.01, 0.01, rodTop - 0.05, 12), m.steel);
    rod.position.set(x, 0.05 + (rodTop - 0.05) / 2, l.stackZ);
    g.add(shadowed(rod));
  }
  g.add(tube(m.frame, 0.34, 0.04, 0.1, 0, rodTop + 0.02, l.stackZ));
  g.add(tube(m.rubber, 0.3, 0.02, 0.14, 0, stackBase - 0.01, l.stackZ));
  const lifted = new Group();
  const LIFTED = 6;
  for (let i = 0; i < n; i++) {
    const plate = tube(m.plate, 0.3, plateH - 0.004, 0.14, 0, stackBase + plateH * (i + 0.5), l.stackZ);
    (i >= n - LIFTED ? lifted : g).add(plate);
  }
  const stackTop = stackBase + plateH * n;
  lifted.add(tube(m.brushed, 0.024, 0.06, 0.024, 0, stackTop + 0.03, l.stackZ));
  g.add(lifted);
  const drop = cable(m.rubber), down = cable(m.rubber);
  g.add(drop, down);
  const bar = latBar(m, l.bar);
  g.add(bar);
  g.userData.update = (props: PropState) => {
    const at = props.bar;
    if (!at) return;
    bar.position.copy(at);
    // A 2:1 cable: the stack rises half as far as the bar comes down.
    const rise = Math.max(0, l.barTopY - at.y) / 2;
    lifted.position.y = rise;
    stretch(drop, p1.clone().setY(l.pulleyY - l.pulleyR * 0.2), at.clone().setY(at.y + l.bar.r + 0.05));
    stretch(down, new Vector3(0, l.pulleyY, l.stackZ), new Vector3(0, stackTop + 0.06 + rise, l.stackZ));
  };
  return g;
}

/**
 * A cable column: a tall steel frame on a floor base, its front track carrying the pulley at
 * the set height, the weight stack behind on guide rods; the cable runs from the pulley to a
 * rope attachment held by the lifter, and the stack rises as the cable is drawn out.
 */
export function cableColumn(m: KitMaterials, l: NonNullable<KitLayout['cable']>): Group {
  const g = new Group();
  const s = 0.08, top = 2.25, stackZ = l.z + 0.22;
  // Base and frame: two uprights (front track and rear), joined at the top.
  g.add(tube(m.frame, 0.62, 0.05, 0.62, l.x, 0.025, l.z + 0.2));
  for (const sx of [-1, 1]) for (const dz of [0.0, 0.42]) g.add(tube(m.rubber, 0.07, 0.012, 0.07, l.x + sx * 0.27, 0.006, l.z + dz));
  g.add(tube(m.frame, s, top, s, l.x, top / 2, l.z));
  for (const sx of [-1, 1]) g.add(tube(m.frame, 0.05, top, 0.05, l.x + sx * 0.25, top / 2, stackZ));
  g.add(tube(m.frame, 0.56, s, 0.5, l.x, top, l.z + 0.2));
  // The pulley carriage on the track, with its pin.
  const at = cablePulley(l);
  g.add(tube(m.brushed, 0.1, 0.16, 0.05, l.x, l.pulleyY, l.z - 0.035));
  const wheel = pulleyWheel(m, 0.045);
  wheel.rotation.y = Math.PI / 2;
  wheel.position.copy(at);
  g.add(wheel);
  // Weight stack on guide rods.
  const plateH = 0.045, n = 14, stackBase = 0.07, rodTop = 1.3;
  for (const x of [-0.13, 0.13]) {
    const rod = new Mesh(new CylinderGeometry(0.01, 0.01, rodTop - 0.05, 12), m.steel);
    rod.position.set(l.x + x, 0.05 + (rodTop - 0.05) / 2, stackZ);
    g.add(shadowed(rod));
  }
  g.add(tube(m.rubber, 0.3, 0.02, 0.14, l.x, stackBase - 0.01, stackZ));
  const lifted = new Group();
  const LIFTED = 5;
  for (let i = 0; i < n; i++) {
    const plate = tube(m.plate, 0.3, plateH - 0.004, 0.14, l.x, stackBase + plateH * (i + 0.5), stackZ);
    (i >= n - LIFTED ? lifted : g).add(plate);
  }
  const stackTop = stackBase + plateH * n;
  lifted.add(tube(m.brushed, 0.024, 0.06, 0.024, l.x, stackTop + 0.03, stackZ));
  g.add(lifted);
  // Cables: from the pulley to the rope's clip, and from the top of the frame down to the stack.
  const run = cable(m.rubber), down = cable(m.rubber);
  g.add(run, down);
  // The rope: two strands from the clip, each ending in a knob.
  const clip = tube(m.brushed, 0.03, 0.05, 0.03, 0, 0, 0);
  g.add(clip);
  const strands = [0, 1].map(() => {
    const st = new Mesh(new CylinderGeometry(0.011, 0.011, 1, 12), m.rubber);
    const inFist = new Mesh(new CylinderGeometry(0.011, 0.011, 1, 12), m.rubber);
    const knob = new Mesh(new SphereGeometry(0.022, 16, 12), m.rubber);
    for (const o of [st, inFist, knob]) o.castShadow = true;
    g.add(st, inFist, knob);
    return { st, inFist, knob };
  });
  g.userData.update = (props: PropState) => {
    const r = props.rope;
    if (!r) return;
    clip.position.copy(r.clip);
    stretch(run, at, r.clip);
    // A 2:1 cable, as on most columns: the stack rises half as far as the rope is drawn out.
    const rise = Math.max(0, at.distanceTo(r.clip) - l.rest) / 2;
    lifted.position.y = rise;
    stretch(down, new Vector3(l.x, top - s / 2, stackZ), new Vector3(l.x, stackTop + 0.06 + rise, stackZ));
    strands.forEach(({ st, inFist, knob }, i) => {
      stretch(st, r.clip, r.via[i]);
      stretch(inFist, r.via[i], r.ends[i]);
      knob.position.copy(r.ends[i]);
    });
  };
  return g;
}

/** A thin rod (unit length along y) to stretch between two points each frame. */
function stretchRod(mat: Material, r: number): Mesh {
  const m = new Mesh(new CylinderGeometry(r, r, 1, 12), mat);
  m.castShadow = true;
  return m;
}

/**
 * A seated cable row station: a long low seat on a floor beam, an angled footplate in front,
 * a low pulley beyond it and the weight tower at the far end; the cable runs from the pulley to
 * a close-grip (V) handle held by the lifter, and the stack rises as the cable is drawn out.
 */
export function rowStation(m: KitMaterials, l: NonNullable<KitLayout['row']>): Group {
  const g = new Group();
  const towerZ = l.pulleyZ + 0.32, top = 1.75, s = 0.07;
  // The floor beam, from behind the seat to the tower.
  const z0 = l.seatZ0 - 0.05, z1 = towerZ + 0.15;
  g.add(tube(m.frame, 0.12, 0.06, z1 - z0, 0, 0.03, (z0 + z1) / 2));
  for (const z of [z0 + 0.06, z1 - 0.06]) {
    g.add(tube(m.frame, 0.5, 0.05, 0.07, 0, 0.025, z));
    for (const x of [-0.23, 0.23]) g.add(tube(m.rubber, 0.05, 0.012, 0.08, x, 0.006, z));
  }
  // The seat: a padded beam on two posts.
  const thick = 0.08, len = l.seatZ1 - l.seatZ0, zc = (l.seatZ0 + l.seatZ1) / 2;
  const seat = pad(m.pad, 0.32, len, thick);
  seat.position.set(0, l.seatTop - thick, zc);
  g.add(seat);
  g.add(tube(m.frame, 0.2, 0.03, len - 0.1, 0, l.seatTop - thick - 0.015, zc));
  for (const z of [l.seatZ0 + 0.12, l.seatZ1 - 0.12]) g.add(tube(m.frame, s, l.seatTop - thick - 0.06, s, 0, (l.seatTop - thick) / 2, z));
  // The footplate, its face square to the soles, on a post from the beam.
  const plate = new Group();
  plate.add(tube(m.frame, l.foot.half * 2, 0.36, 0.02, 0, 0, -0.01));
  for (const x of [-1, 1]) plate.add(tube(m.rubber, l.foot.half - 0.02, 0.3, 0.006, x * (l.foot.half / 2 + 0.005), 0, 0.002));
  plate.add(tube(m.frame, l.foot.half * 2, 0.035, 0.05, 0, -0.18, -0.03));
  plate.position.set(0, l.foot.y, l.foot.z);
  plate.rotation.x = -(Math.PI / 2 + l.foot.tilt);
  g.add(plate);
  const back = new Vector3(0, Math.cos(l.foot.tilt), -Math.sin(l.foot.tilt)).multiplyScalar(-0.04);
  g.add(strut(m.frame, new Vector3(0, 0.06, l.foot.z + 0.12), new Vector3(0, l.foot.y, l.foot.z).add(back), 0.06));
  // The low pulley on its housing.
  const at = new Vector3(0, l.pulleyY, l.pulleyZ);
  g.add(tube(m.frame, 0.06, l.pulleyY - 0.06, 0.06, 0, (l.pulleyY - 0.06) / 2 + 0.03, l.pulleyZ + 0.06));
  g.add(tube(m.brushed, 0.07, 0.12, 0.1, 0, l.pulleyY, l.pulleyZ + 0.04));
  const wheel = pulleyWheel(m, 0.04);
  wheel.position.copy(at);
  g.add(wheel);
  // The tower: two uprights joined at the top, the stack on guide rods between them.
  for (const x of [-0.25, 0.25]) g.add(tube(m.frame, 0.05, top, 0.05, x, top / 2, towerZ));
  g.add(tube(m.frame, 0.56, s, 0.12, 0, top, towerZ));
  const plateH = 0.045, n = 14, stackBase = 0.07, rodTop = 1.3;
  for (const x of [-0.13, 0.13]) {
    const r = new Mesh(new CylinderGeometry(0.01, 0.01, rodTop - 0.05, 12), m.steel);
    r.position.set(x, 0.05 + (rodTop - 0.05) / 2, towerZ);
    g.add(shadowed(r));
  }
  g.add(tube(m.rubber, 0.3, 0.02, 0.14, 0, stackBase - 0.01, towerZ));
  const lifted = new Group();
  for (let i = 0; i < n; i++) (i >= n - 5 ? lifted : g).add(tube(m.plate, 0.3, plateH - 0.004, 0.14, 0, stackBase + plateH * (i + 0.5), towerZ));
  const stackTop = stackBase + plateH * n;
  lifted.add(tube(m.brushed, 0.024, 0.06, 0.024, 0, stackTop + 0.03, towerZ));
  g.add(lifted);
  // Cables: handle to pulley; on from the pulley to the tower and up it (fixed); down to the stack.
  const run = cable(m.rubber), down = cable(m.rubber);
  const behind = new Vector3(0, l.pulleyY, towerZ - 0.1), up = new Vector3(0, top - s / 2, towerZ - 0.1);
  const fixed1 = cable(m.rubber), fixed2 = cable(m.rubber);
  stretch(fixed1, at, behind);
  stretch(fixed2, behind, up);
  g.add(run, down, fixed1, fixed2);
  // The V handle: a swivel clip, two rods to each grip's ends, and the rubber grips.
  const clip = tube(m.brushed, 0.03, 0.03, 0.05, 0, 0, 0);
  g.add(clip);
  const rods = [0, 1, 2, 3].map(() => stretchRod(m.steel, 0.008));
  const grips = [0, 1].map(() => stretchRod(m.rubber, 0.016));
  g.add(...rods, ...grips);
  g.userData.update = (props: PropState) => {
    const v = props.vHandle;
    if (!v) return;
    clip.position.copy(v.clip);
    stretch(run, at, v.clip);
    const rise = Math.max(0, at.distanceTo(v.clip) - l.rest) / 2;
    lifted.position.y = rise;
    stretch(down, new Vector3(0, top - s / 2, towerZ), new Vector3(0, stackTop + 0.06 + rise, towerZ));
    [0, 1].forEach((i) => {
      const a = v.grips[i].clone().addScaledVector(v.axis[i], 0.065), b = v.grips[i].clone().addScaledVector(v.axis[i], -0.065);
      stretch(grips[i], a, b);
      stretch(rods[i * 2], v.clip, a);
      stretch(rods[i * 2 + 1], v.clip, b);
    });
  };
  return g;
}

/** Where each pulley of a cable crossover is (world): on the inner face of its column, [left, right]. */
export const crossoverPulleys = (l: NonNullable<KitLayout['crossover']>): [Vector3, Vector3] =>
  [new Vector3(l.x - 0.07, l.pulleyY, l.z), new Vector3(-l.x + 0.07, l.pulleyY, l.z)];

/**
 * A cable crossover: two columns facing each other across the lifter, each a steel frame with
 * its pulley on the inner track and a weight stack behind; a single (D) handle on each cable,
 * the stacks rising as the cables are drawn out.
 */
export function crossoverStation(m: KitMaterials, l: NonNullable<KitLayout['crossover']>): Group {
  const g = new Group();
  const top = 2.25, s = 0.08;
  const pulleys = crossoverPulleys(l);
  const towers = [1, -1].map((side) => {
    // Built facing −z with the track at local z = 0, then turned to face the middle.
    const t = new Group();
    t.position.set(side * l.x, 0, l.z);
    t.rotation.y = side * Math.PI / 2;
    t.add(tube(m.frame, 0.62, 0.05, 0.62, 0, 0.025, 0.2));
    for (const sx of [-1, 1]) for (const dz of [0.0, 0.42]) t.add(tube(m.rubber, 0.07, 0.012, 0.07, sx * 0.27, 0.006, dz));
    t.add(tube(m.frame, s, top, s, 0, top / 2, 0));
    for (const sx of [-1, 1]) t.add(tube(m.frame, 0.05, top, 0.05, sx * 0.25, top / 2, 0.22));
    t.add(tube(m.frame, 0.56, s, 0.5, 0, top, 0.2));
    t.add(tube(m.brushed, 0.1, 0.16, 0.05, 0, l.pulleyY, -0.035));
    const wheel = pulleyWheel(m, 0.045);
    wheel.position.set(0, l.pulleyY, -0.07);
    t.add(wheel);
    const plateH = 0.045, n = 14, stackBase = 0.07, rodTop = 1.3;
    for (const x of [-0.13, 0.13]) {
      const r = new Mesh(new CylinderGeometry(0.01, 0.01, rodTop - 0.05, 12), m.steel);
      r.position.set(x, 0.05 + (rodTop - 0.05) / 2, 0.22);
      t.add(shadowed(r));
    }
    t.add(tube(m.rubber, 0.3, 0.02, 0.14, 0, stackBase - 0.01, 0.22));
    const lifted = new Group();
    for (let i = 0; i < n; i++) (i >= n - 5 ? lifted : t).add(tube(m.plate, 0.3, plateH - 0.004, 0.14, 0, stackBase + plateH * (i + 0.5), 0.22));
    const stackTop = stackBase + plateH * n;
    lifted.add(tube(m.brushed, 0.024, 0.06, 0.024, 0, stackTop + 0.03, 0.22));
    t.add(lifted);
    const down = cable(m.rubber);
    t.add(down);
    t.userData.side = side;
    g.add(t);
    return { lifted, down, stackTop };
  });
  const runs = [0, 1].map(() => cable(m.rubber));
  const clips = [0, 1].map(() => tube(m.brushed, 0.025, 0.04, 0.025, 0, 0, 0));
  const frames = [0, 1, 2, 3].map(() => stretchRod(m.steel, 0.007));
  const grips = [0, 1].map(() => stretchRod(m.rubber, 0.017));
  g.add(...runs, ...clips, ...frames, ...grips);
  g.userData.update = (props: PropState) => {
    const h = props.dHandles;
    if (!h) return;
    [0, 1].forEach((i) => {
      clips[i].position.copy(h.clip[i]);
      stretch(runs[i], pulleys[i], h.clip[i]);
      const rise = Math.max(0, pulleys[i].distanceTo(h.clip[i]) - l.rest) / 2;
      const tw = towers[i];
      tw.lifted.position.y = rise;
      stretch(tw.down, new Vector3(0, top - s / 2, 0.22), new Vector3(0, tw.stackTop + 0.06 + rise, 0.22));
      const a = h.grips[i].clone().addScaledVector(h.axis[i], 0.06), b = h.grips[i].clone().addScaledVector(h.axis[i], -0.06);
      stretch(grips[i], a, b);
      stretch(frames[i * 2], h.clip[i], a);
      stretch(frames[i * 2 + 1], h.clip[i], b);
    });
  };
  return g;
}

/** A lever's turn about x (radians) for a roller at `d` from the pivot (in the y–z plane): 0 hangs straight down. */
export const leverAngle = (d: Vector3) => Math.atan2(d.z, -d.y);

/**
 * An ab wheel: a rubber tyre on a hub with spokes (so the roll can be seen), a steel axle
 * through it with a foam grip at each end. Built along x and centred on the axle; `update`
 * places it and turns the wheel (the grips stay level in the hands).
 */
export function abWheel(m: KitMaterials): Group {
  const g = new Group();
  const W = AB_WHEEL;
  const wheel = new Group();
  wheel.add(xCyl(m.rubber, W.r, -W.half, W.half, 48));
  for (const s of [-1, 1]) {
    // A recessed hub face with three spokes on each side.
    wheel.add(xCyl(m.plate, W.r * 0.8, s * W.half, s * (W.half + 0.002), 40));
    for (let k = 0; k < 3; k++) {
      const spoke = tube(m.brushed, 0.006, W.r * 1.38, 0.014, s * (W.half + 0.004), 0, 0);
      spoke.rotation.x = (k * Math.PI) / 3;
      wheel.add(spoke);
    }
    wheel.add(xCyl(m.brushed, 0.024, s * W.half, s * (W.half + 0.008), 24));
  }
  g.add(wheel);
  g.add(xCyl(m.steel, 0.011, -W.axle, W.axle, 20));
  for (const s of [-1, 1]) {
    g.add(xCyl(m.rubber, W.gripR, s * (W.grip - 0.05), s * (W.grip + 0.045), 24));
    g.add(xCyl(m.brushed, 0.02, s * W.axle, s * (W.axle - 0.006), 20));
  }
  g.userData.update = (p: PropState) => {
    if (!p.wheel) return;
    g.position.copy(p.wheel.at);
    wheel.rotation.x = p.wheel.spin;
  };
  return g;
}

/**
 * A medicine ball: rubber with two raised seams at right angles (so its turn can be seen).
 * `update` places and turns it.
 */
export function medicineBall(m: KitMaterials): Group {
  const g = new Group();
  const r = MED_BALL.r;
  g.add(shadowed(new Mesh(new SphereGeometry(r, 48, 32), m.rubber)));
  for (const turn of [0, Math.PI / 2]) {
    const seam = shadowed(new Mesh(new TorusGeometry(r, 0.0035, 8, 64), m.plate));
    seam.rotation.y = turn;
    g.add(seam);
  }
  g.userData.update = (p: PropState) => {
    if (!p.ball) return;
    g.position.copy(p.ball.at);
    g.quaternion.copy(p.ball.turn);
  };
  return g;
}

/**
 * A cast-iron kettlebell: a ball with a flat base, two horns rising from it and the handle
 * across their tops. Built with the handle up (+y) along x; `update` places and turns it.
 */
export function kettlebell(m: KitMaterials): Group {
  const g = new Group();
  const ball = shadowed(new Mesh(new SphereGeometry(KB.r, 40, 28), m.plate));
  ball.scale.set(1, 0.96, 1);
  g.add(ball);
  g.add(placeY(xCyl(m.plate, KB.r * 0.62, -0.002, 0.002, 32), -KB.r * 0.93, true));
  const top = KB.handleUp;
  for (const s of [-1, 1]) g.add(rod(m.plate, KB.handleR, new Vector3(s * KB.handleHalf * 0.9, KB.r * 0.55, 0), new Vector3(s * KB.handleHalf, top - 0.012, 0), 16));
  g.add(placeY(xCyl(m.plate, KB.handleR, -KB.handleHalf - 0.008, KB.handleHalf + 0.008, 20), top));
  g.userData.update = (p: PropState) => {
    if (!p.kettlebell) return;
    g.position.copy(p.kettlebell.at);
    g.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), p.kettlebell.up.clone().normalize());
  };
  return g;
}
function placeY(mesh: Mesh, y: number, flat = false): Mesh {
  mesh.position.y = y;
  if (flat) mesh.rotation.set(0, 0, 0);
  return mesh;
}

/**
 * A stationary (spin) bike built to suit the rider: a floor frame with two feet, a weighted
 * flywheel at the front under a housing, the crank axle with two cranks and flat pedals, the
 * saddle on its post and the handlebar on its stem. `update` turns the cranks and tilts each
 * pedal to the foot on it.
 */
export function stationaryBike(m: KitMaterials, l: NonNullable<KitLayout['bike']>): Group {
  const g = new Group();
  const S = 0.055;
  const crank = new Vector3(0, l.crankY, l.crankZ);
  const rear = new Vector3(0, 0.05, l.saddleZ - 0.45), front = new Vector3(0, 0.05, l.crankZ + 0.62);
  // Floor feet and the beam between them.
  for (const z of [rear.z, front.z]) g.add(tube(m.frame, 0.56, 0.05, 0.08, 0, 0.025, z));
  g.add(tube(m.frame, 0.08, 0.05, front.z - rear.z, 0, 0.05, (rear.z + front.z) / 2));
  // The flywheel in front, half under a housing.
  const flyC = new Vector3(0, 0.3, l.crankZ + 0.36);
  const placeAt = (mesh: Mesh, at: Vector3) => { mesh.position.set(at.x + mesh.position.x, at.y, at.z); return mesh; };
  g.add(placeAt(xCyl(m.plate, 0.24, -0.022, 0.022, 48), flyC));
  g.add(placeAt(xCyl(m.brushed, 0.03, -0.05, 0.05, 20), flyC));
  // The guard over the top half of the flywheel.
  const guard = new Mesh(new CylinderGeometry(0.262, 0.262, 0.07, 48, 1, true, 0, Math.PI), m.frame);
  guard.rotation.z = Math.PI / 2;
  guard.rotation.y = Math.PI / 2;
  g.add(placeAt(shadowed(guard), flyC));
  // Frame: down tube from the front foot past the flywheel to the crank, seat tube to the saddle, stem to the bars.
  const seatTop = new Vector3(0, l.saddleY - 0.06, l.saddleZ);
  const barTop = new Vector3(0, l.barY - 0.04, l.barZ - 0.06);
  g.add(strut(m.frame, front.clone().setY(0.07), crank, S));
  g.add(strut(m.frame, rear.clone().setY(0.07), crank, S));
  g.add(strut(m.frame, crank, seatTop, S));
  g.add(strut(m.frame, crank.clone().add(new Vector3(0, 0.05, 0.25)), barTop, S));
  g.add(strut(m.frame, crank.clone().add(new Vector3(0, 0.05, 0.25)), front.clone().setY(0.07).add(new Vector3(0, 0, -0.1)), S * 0.8));
  // Saddle: padded, wide at the back under the sit bones, narrowing to a short nose (saddle.ts).
  const sg = new ExtrudeGeometry(saddleOutline(), { depth: SADDLE.depth, bevelEnabled: true, bevelSize: SADDLE.bevel, bevelThickness: SADDLE.bevel, bevelSegments: 4, curveSegments: 16 });
  // The outline is drawn in x and z (as x and y); stand it up so its thickness is along y, the top at 0.
  sg.rotateX(Math.PI / 2);
  sg.translate(0, SADDLE.depth + SADDLE.bevel, 0);
  const saddle = shadowed(new Mesh(sg, m.pad));
  // Its top (bevel included) at the saddle's height.
  saddle.position.set(0, l.saddleY - SADDLE_THICK, l.saddleZ);
  g.add(saddle);
  // Handlebar: a bar across with rubber grips, on its stem.
  g.add(placeAt(xCyl(m.steel, 0.014, -l.barHalf - 0.06, l.barHalf + 0.06, 20), new Vector3(0, l.barY, l.barZ)));
  for (const sx of [-1, 1]) {
    const grip = xCyl(m.rubber, 0.019, sx * (l.barHalf - 0.055), sx * (l.barHalf + 0.06), 24);
    grip.position.y = l.barY; grip.position.z = l.barZ;
    g.add(grip);
  }
  g.add(strut(m.frame, barTop, new Vector3(0, l.barY, l.barZ), 0.04));
  // Crank axle housing, and the turning cranks with pedals.
  g.add(placeAt(xCyl(m.brushed, 0.04, -0.07, 0.07, 24), crank));
  const arms: { arm: Group; pedal: Mesh }[] = [];
  for (const sx of [1, -1]) {
    const arm = new Group();
    arm.position.copy(crank);
    const bar = tube(m.brushed, CRANK.armWidth, l.crank + 0.03, CRANK.armDepth, sx * CRANK.armX, l.crank / 2, 0);
    arm.add(bar);
    const pedal = shadowed(new Mesh(new BoxGeometry(0.1, 0.022, 0.095), m.rubber));
    pedal.position.set(sx * l.pedalX, l.crank, 0);
    arm.add(pedal);
    // The pedal's spindle, from the crank arm out to the pedal.
    arm.add(placeAt(xCyl(m.steel, 0.008, sx * CRANK.armX, sx * (l.pedalX - 0.04), 12), new Vector3(0, l.crank, 0)));
    g.add(arm);
    arms.push({ arm, pedal });
  }
  g.userData.update = (p: PropState) => {
    if (!p.crank) return;
    arms.forEach(({ arm, pedal }, i) => {
      const a = p.crank!.angle + i * Math.PI;
      // Turning forward: the top of the crank moves towards +z.
      arm.rotation.x = a;
      pedal.rotation.x = -a - p.crank!.pitch[i];
    });
  };
  return g;
}

/**
 * A leg extension or lying leg curl machine: a steel frame with the seat and back pad (or the
 * lying pad and its handles), a lever on the right turning about the knees' line with a roller
 * pad across the legs at its end, and a weight stack beside it that rises as the lever turns.
 */
export function legMachine(m: KitMaterials, l: NonNullable<KitLayout['legMachine']>): Group {
  const g = new Group();
  const S = 0.06, side = -0.3;
  const pivot = new Vector3(0, l.pivotY, l.pivotZ);
  if (l.kind === 'extension') {
    const top = l.seatTop!, z0 = l.seatZ0!, z1 = l.seatZ1!, thick = 0.08;
    const seat = pad(m.pad, 0.4, z1 - z0, thick);
    seat.position.set(0, top - thick, (z0 + z1) / 2);
    g.add(seat);
    g.add(tube(m.frame, 0.12, 0.06, z1 - z0 + 0.5, 0, 0.03, (z0 + z1) / 2 - 0.1));
    g.add(tube(m.frame, S, top - thick - 0.06, S, 0, (top - thick) / 2, (z0 + z1) / 2));
    for (const z of [z0 - 0.3, z1 + 0.05]) g.add(tube(m.frame, 0.56, 0.05, 0.07, 0, 0.025, z));
    // The back pad, its face leaning back from the seat's back edge.
    const len = 0.62, a = l.backAngle!;
    const back = new Group();
    const inner = pad(m.pad, 0.4, len, 0.08);
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = len / 2 + 0.04;
    back.add(inner);
    back.position.set(0, top, l.backZ!);
    back.rotation.x = -a;
    g.add(back);
    const behind = new Vector3(0, top + 0.3 * Math.cos(a), l.backZ! - 0.3 * Math.sin(a) - 0.1);
    g.add(strut(m.frame, new Vector3(0, 0.06, z0 - 0.25), behind, S));
    // Hand grips beside the seat.
    for (const x of [-1, 1]) {
      g.add(strut(m.frame, new Vector3(x * 0.22, top - thick - 0.02, 0.0), new Vector3(x * 0.27, top + 0.06, 0.0), 0.035));
      g.add(rod(m.rubber, 0.017, new Vector3(x * 0.27, top + 0.06, -0.06), new Vector3(x * 0.27, top + 0.06, 0.1)));
    }
    // The pivot's housing on the right, up from the front of the frame.
    g.add(strut(m.frame, new Vector3(side - 0.04, 0.06, z1 + 0.05), new Vector3(side - 0.04, l.pivotY, l.pivotZ), S));
  } else {
    const top = l.padTop!, z0 = l.padZ0!, z1 = l.padZ1!, thick = 0.08;
    const bench = pad(m.pad, 0.36, z1 - z0, thick);
    bench.position.set(0, top - thick, (z0 + z1) / 2);
    g.add(bench);
    g.add(tube(m.frame, 0.12, 0.06, z1 - z0 + 0.6, 0, 0.03, (z0 + z1) / 2));
    for (const z of [z0 + 0.15, z1 - 0.15]) {
      g.add(tube(m.frame, S, top - thick - 0.06, S, 0, (top - thick) / 2, z));
      g.add(tube(m.frame, 0.56, 0.05, 0.07, 0, 0.025, z));
    }
    // Handles in front, under the end of the pad.
    const hy = l.handleY!, hz = l.handleZ!;
    g.add(strut(m.frame, new Vector3(0, top - thick - 0.02, z1 - 0.1), new Vector3(0, hy, hz), S));
    g.add(xCyl(m.frame, 0.016, -0.24, 0.24));
    g.children[g.children.length - 1].position.set(0, hy, hz);
    for (const x of [-1, 1]) g.add(rod(m.rubber, 0.018, new Vector3(x * 0.15, hy, hz), new Vector3(x * 0.25, hy, hz)));
    g.add(strut(m.frame, new Vector3(side - 0.04, 0.06, z0 - 0.05), new Vector3(side - 0.04, l.pivotY, l.pivotZ), S));
  }
  // The lever: an arm from the pivot (outside the right leg) to the roller across both legs.
  const cam = xCyl(m.brushed, 0.07, side - 0.07, side - 0.02, 32);
  cam.position.set(side - 0.045, pivot.y, pivot.z);
  g.add(cam);
  const lever = new Group();
  lever.position.copy(pivot);
  const arm = new Mesh(new BoxGeometry(0.035, 1, 0.05), m.frame);
  arm.position.set(side, -0.5, 0);
  lever.add(shadowed(arm));
  const along = new Mesh(new CylinderGeometry(0.014, 0.014, 1, 12), m.steel);
  along.rotation.z = Math.PI / 2;
  lever.add(shadowed(along));
  const roller = xCyl(m.pad, l.padR, -0.2, 0.2, 32);
  lever.add(roller);
  for (const x of [-0.205, 0.205]) {
    const cap = xCyl(m.brushed, l.padR * 0.5, x - 0.004, x + 0.004, 16);
    lever.add(cap);
  }
  g.add(lever);
  // The weight stack beside the machine.
  const stackX = side - 0.32, stackZ = l.pivotZ - 0.15;
  for (const x of [-0.13, 0.13]) {
    const r = new Mesh(new CylinderGeometry(0.01, 0.01, 1.05, 12), m.steel);
    r.position.set(stackX, 0.575, stackZ + x);
    g.add(shadowed(r));
  }
  for (const z of [-0.2, 0.2]) g.add(tube(m.frame, 0.05, 1.25, 0.05, stackX, 0.625, stackZ + z));
  g.add(tube(m.frame, 0.16, 0.05, 0.46, stackX, 1.25, stackZ));
  const plateH = 0.045, n = 10;
  const lifted = new Group();
  for (let i = 0; i < n; i++) (i >= n - 4 ? lifted : g).add(tube(m.plate, 0.14, plateH - 0.004, 0.3, stackX, 0.07 + plateH * (i + 0.5), stackZ));
  g.add(lifted);
  g.userData.update = (props: PropState) => {
    const r = props.roller;
    if (!r) return;
    const d = r.clone().sub(pivot);
    d.x = 0;
    const len = d.length(), a = leverAngle(d);
    lever.rotation.x = -a;
    arm.scale.y = len + 0.03;
    arm.position.y = -(len + 0.03) / 2;
    along.scale.y = 0.2 - side;
    along.position.set((0.2 + side) / 2, -len, 0);
    roller.position.set(0, -len, 0);
    lever.children.slice(3).forEach((c) => { c.position.y = -len; });
    lifted.position.y = Math.max(0, Math.abs(a - l.rest)) * 0.12;
  };
  return g;
}

/** A rotation taking local x, y, z to these (right-handed) world axes. */
const basisQ = (x: Vector3, y: Vector3, z: Vector3) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
/** A steel tube of square section `w` from a to b. */
function strut(mat: Material, a: Vector3, b: Vector3, w: number): Mesh {
  const d = b.clone().sub(a), m = new Mesh(new BoxGeometry(w, d.length(), w), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return shadowed(m);
}

/**
 * A 45° leg press, built to suit the figure: a reclined back pad and seat on a frame, two
 * rails rising at 45° from beside the seat, and the sled on them: a rubber-faced footplate on
 * a carriage with a weight horn each side carrying two plates. `update(props)` slides the sled
 * to its travel. The horns and plates on each side are tagged for see-through views.
 */
export function legPressMachine(m: KitMaterials, l: NonNullable<KitLayout['legPress']>): Group {
  const g = new Group();
  const X = new Vector3(1, 0, 0);
  // Where the back pad's face meets the seat's (in the y–z plane).
  const det = TRUNK_OUT.y * SEAT_UP.z - TRUNK_OUT.z * SEAT_UP.y;
  const J = new Vector3(0, (l.back * SEAT_UP.z - TRUNK_OUT.z * l.seat) / det, (TRUNK_OUT.y * l.seat - l.back * SEAT_UP.y) / det);
  const h = 0.08;
  const backPad = pad(m.pad, 0.52, 0.86, h, 0.03, 0.012);
  backPad.quaternion.copy(basisQ(X, TRUNK_OUT, TRUNK_UP.clone().negate()));
  backPad.position.copy(J).addScaledVector(TRUNK_UP, 0.46).addScaledVector(TRUNK_OUT, -h);
  const seatPad = pad(m.pad, 0.5, 0.46, h, 0.03, 0.012);
  seatPad.quaternion.copy(basisQ(X, SEAT_UP, SEAT_ALONG));
  seatPad.position.copy(J).addScaledVector(SEAT_ALONG, 0.25).addScaledVector(SEAT_UP, -h);
  // A head rest built out from the back pad to meet the back of the head.
  const hd = Math.max(h, l.headRest - l.back + h);
  const headPad = pad(m.pad, 0.28, 0.24, hd, 0.03, 0.012);
  headPad.quaternion.copy(backPad.quaternion);
  headPad.position.set(0, 0, 0).addScaledVector(TRUNK_UP, l.headUp).addScaledVector(TRUNK_OUT, l.headRest - hd);
  g.add(backPad, seatPad, headPad);
  // Seat frame: boards under the pads, posts to a floor beam.
  const under = (p: Vector3, n: Vector3, d = 0.13) => p.clone().addScaledVector(n, -d);
  const seatLo = under(J.clone().addScaledVector(SEAT_ALONG, 0.25), SEAT_UP);
  const backHi = under(J.clone().addScaledVector(TRUNK_UP, 0.7), TRUNK_OUT);
  const corner = under(under(J, SEAT_UP, 0.1), TRUNK_OUT, 0.1);
  g.add(strut(m.frame, corner, backHi, 0.07), strut(m.frame, corner, under(J.clone().addScaledVector(SEAT_ALONG, 0.45), SEAT_UP), 0.07));
  g.add(strut(m.frame, new Vector3(0, 0.03, seatLo.z), seatLo, 0.07));
  g.add(strut(m.frame, new Vector3(0, 0.03, backHi.z), backHi, 0.06));
  // Handles beside the seat, on arms from its frame.
  for (const [i, sx] of [[0, 1], [1, -1]] as const) {
    const hd = l.handles[i];
    const grip = new Mesh(new CylinderGeometry(0.017, 0.017, 0.16, 16), m.rubber);
    grip.position.copy(hd);
    grip.quaternion.setFromUnitVectors(UP, HANDLE_AXIS);
    g.add(shadowed(grip));
    const foot = hd.clone().addScaledVector(HANDLE_AXIS, -0.12);
    g.add(strut(m.steel, hd.clone().addScaledVector(HANDLE_AXIS, -0.08), foot, 0.02));
    g.add(strut(m.frame, foot, new Vector3(sx * 0.2, foot.y - 0.06, foot.z), 0.03));
  }
  // Rails: under the sled's path, from below the bottom to past the top.
  const railAt = (s: number, x: number) => plateAt(l, s).setX(x).addScaledVector(ALONG, 0.14).addScaledVector(PLATE_UP, -0.38);
  const r0 = l.bottom - 0.3, r1 = l.top + 0.75;
  for (const x of [-0.24, 0.24]) {
    g.add(strut(m.steel, railAt(r0, x), railAt(r1, x), 0.045));
    for (const s of [r0 + 0.05, r1 - 0.05]) { const a = railAt(s, x); g.add(strut(m.frame, new Vector3(x, 0.03, a.z), a, 0.06)); }
  }
  // Floor beams joining the seat to the rails, with rubber feet.
  const zs = [Math.min(seatLo.z, backHi.z) - 0.1, railAt(r1, 0).z + 0.05];
  for (const x of [-0.24, 0.24]) g.add(tube(m.frame, 0.07, 0.05, zs[1] - zs[0], x, 0.025, (zs[0] + zs[1]) / 2));
  for (const z of zs) g.add(tube(m.frame, 0.62, 0.05, 0.08, 0, 0.025, z));
  // The sled: local x across, y up the rails, z down the plate's face.
  const sled = new Group();
  sled.quaternion.copy(basisQ(X, ALONG, PLATE_UP.clone().negate()));
  sled.add(tube(m.rubber, 0.72, 0.008, 0.62, 0, -0.004, 0));     // grip face
  sled.add(tube(m.frame, 0.72, 0.03, 0.62, 0, 0.015, 0));        // plate
  sled.add(tube(m.frame, 0.56, 0.22, 0.12, 0, 0.14, 0.3));       // carriage over the rails
  sled.add(tube(m.frame, 0.08, 0.2, 0.5, 0, 0.12, 0.05));        // spine behind the plate
  const plate = plateGeometry();
  for (const sx of [-1, 1]) {
    const before = sled.children.length;
    const horn = xCyl(m.steel, BAR.sleeveR, sx * 0.28, sx * 0.62, 20);
    horn.position.y = 0.17;
    horn.position.z = 0.2;
    sled.add(horn);
    for (const k of [0, 1]) {
      const p = shadowed(new Mesh(plate, m.plateMoulded));
      p.position.set(sx * (0.34 + 0.0235 + k * 0.05), 0.17, 0.2);
      sled.add(p);
    }
    for (const o of sled.children.slice(before)) o.userData.side = sx;
  }
  g.add(sled);
  g.userData.update = (props: PropState) => {
    if (props.sled === undefined) return;
    sled.position.copy(plateAt(l, props.sled));
  };
  g.userData.update({ sled: l.top });
  return g;
}

/**
 * Draws the tagged equipment on one side (±1) see-through, or none (0). Materials are
 * swapped for faint transparent copies made once per material.
 */
export function seeThrough(g: Group, side: number) {
  g.traverse((o) => {
    if (!(o instanceof Mesh) || o.userData.side === undefined) return;
    const solid: Material = o.userData.solid ?? o.material;
    o.userData.solid = solid;
    if (o.userData.side === side) {
      let ghost: Material | undefined = solid.userData.ghost;
      if (!ghost) {
        ghost = solid.clone();
        ghost.transparent = true;
        ghost.opacity = 0.16;
        ghost.depthWrite = false;
        solid.userData.ghost = ghost;
      }
      o.material = ghost;
      o.castShadow = false;
    } else {
      o.material = solid;
      o.castShadow = true;
    }
  });
}

export function disposeGroup(g: Group) {
  g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    (o.userData.solid as Material | undefined)?.userData.ghost?.dispose();
  });
}

/**
 * An indoor rower along z: a monorail on a back foot and the front legs, the seat on a carriage
 * that slides along it, two angled footplates with heel cups and straps, the flywheel housing
 * (a round cage with a cover) at the front with the monitor on its arm, the chain from the
 * housing to the handle, and the handle (a bar with rubber grips at its ends). `update(props)`
 * slides the seat and moves the handle and chain.
 */
const placed = (o: Mesh, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };

export function rowingMachine(m: KitMaterials, l: NonNullable<KitLayout['erg']>): Group {
  const g = new Group();
  const h = l.housing, railTop = l.seatTop - l.seatThick - 0.05, railZ1 = h.z - 0.1;
  // The rail: a wide beam, a back foot with rubber pads, and the front legs under the housing.
  g.add(tube(m.frame, 0.1, 0.06, railZ1 - l.railZ0, 0, railTop - 0.03, (l.railZ0 + railZ1) / 2));
  g.add(tube(m.steel, 0.05, 0.004, railZ1 - l.railZ0 - 0.04, 0, railTop + 0.002, (l.railZ0 + railZ1) / 2));
  g.add(strut(m.frame, new Vector3(0, 0.03, l.railZ0 + 0.04), new Vector3(0, railTop - 0.05, l.railZ0 + 0.05), 0.06));
  g.add(tube(m.frame, 0.46, 0.04, 0.07, 0, 0.02, l.railZ0 + 0.04));
  for (const x of [-0.2, 0.2]) g.add(tube(m.rubber, 0.06, 0.012, 0.08, x, 0.006, l.railZ0 + 0.04));
  const legZ = h.z - 0.02;
  g.add(strut(m.frame, new Vector3(0, railTop - 0.05, legZ - 0.25), new Vector3(0, 0.05, legZ), 0.07));
  g.add(tube(m.frame, 0.56, 0.05, 0.08, 0, 0.025, legZ));
  for (const x of [-0.25, 0.25]) g.add(tube(m.rubber, 0.06, 0.012, 0.09, x, 0.006, legZ));
  // The seat on its carriage (moves).
  const seat = new Group();
  const cushion = pad(m.pad, l.seatWidth, l.seatLen, l.seatThick, 0.04, 0.015);
  cushion.position.y = l.seatTop - l.seatThick;
  seat.add(cushion);
  seat.add(tube(m.frame, 0.16, 0.035, l.seatLen - 0.08, 0, railTop + 0.03, 0));
  for (const z of [-0.08, 0.08]) seat.add(placed(xCyl(m.rubber, 0.018, -0.07, 0.07, 16), 0, railTop + 0.02, z));
  g.add(seat);
  // The footplates: square to the soles, heel cups, straps over the forefoot; on a frame from the rail.
  const plates = new Group();
  const tilt = l.foot.tilt;
  for (const s of [-1, 1]) {
    const x = s * l.foot.half;
    plates.add(tube(m.frame, 0.13, 0.33, 0.02, x, 0.02, -0.01));
    plates.add(tube(m.rubber, 0.11, 0.3, 0.005, x, 0.02, 0.0025));
    plates.add(tube(m.frame, 0.13, 0.03, 0.06, x, -0.135, 0.03));
    // The strap: a band across the foot, its ends down to the plate's edges.
    const up = l.foot.strapUp, along = l.foot.strapAlong;
    plates.add(tube(m.rubber, 0.12, 0.04, 0.008, x, along, up));
    for (const e of [-1, 1]) plates.add(tube(m.rubber, 0.008, 0.04, up, x + e * 0.06, along, up / 2));
  }
  plates.add(tube(m.frame, l.foot.half * 2 + 0.13, 0.04, 0.03, 0, -0.08, -0.035));
  plates.position.set(0, l.foot.y, l.foot.z);
  plates.rotation.x = -(Math.PI / 2 + tilt);
  g.add(plates);
  const back = new Vector3(0, Math.cos(tilt), -Math.sin(tilt)).multiplyScalar(-0.05);
  g.add(strut(m.frame, new Vector3(0, railTop - 0.02, l.foot.z + 0.08), new Vector3(0, l.foot.y, l.foot.z).add(back), 0.05));
  // The flywheel housing: a round cover turned about x with slatted vents on each face, a rim and the axle's hub.
  const rim = new Mesh(new TorusGeometry(h.r, 0.02, 12, 48), m.frame);
  rim.rotation.y = Math.PI / 2;
  rim.position.set(0, h.y, h.z);
  g.add(shadowed(rim));
  g.add(placed(xCyl(m.rubber, h.r - 0.005, -0.09, 0.09, 48), 0, h.y, h.z));
  for (const x of [-0.092, 0.092]) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, slat = tube(m.frame, 0.006, h.r * 0.55, 0.018, x, 0, 0);
      slat.position.set(x, h.y + Math.cos(a) * h.r * 0.55, h.z + Math.sin(a) * h.r * 0.55);
      slat.rotation.x = -a;
      g.add(slat);
    }
    g.add(placed(xCyl(m.brushed, 0.055, x - 0.012, x + 0.012, 24), 0, h.y, h.z));
  }
  g.add(strut(m.frame, new Vector3(0, railTop - 0.04, railZ1 - 0.05), new Vector3(0, h.y - h.r * 0.6, h.z - h.r * 0.6), 0.07));
  // The monitor on its arm, angled to the rower.
  const armBase = new Vector3(0, h.y + h.r * 0.8, h.z - h.r * 0.4), armTop = new Vector3(0, h.y + h.r + 0.42, h.z - 0.3);
  g.add(strut(m.frame, armBase, armTop, 0.035));
  const screen = new Group();
  screen.add(tube(m.frame, 0.22, 0.17, 0.04, 0, 0, 0));
  screen.add(tube(m.rubber, 0.17, 0.12, 0.004, 0, 0.005, -0.021));
  screen.position.copy(armTop).add(new Vector3(0, 0.05, -0.02));
  screen.rotation.x = 0.35;
  g.add(screen);
  // The chain (from the housing's mouth) and the handle.
  const mouth = new Vector3(0, 0, 0);
  const chain = stretchRod(m.brushed, 0.005);
  const bar = stretchRod(m.frame, l.handle.r * 0.8);
  const grips = [0, 1].map(() => stretchRod(m.rubber, l.handle.r));
  g.add(chain, bar, ...grips);
  g.userData.update = (props: PropState) => {
    const e = props.erg;
    if (!e) return;
    seat.position.z = e.seatZ;
    mouth.set(0, e.handle.y, h.z - Math.sqrt(Math.max(0, h.r * h.r - (e.handle.y - h.y) ** 2)));
    stretch(chain, mouth, e.handle);
    const L = new Vector3(l.handle.half, 0, 0);
    stretch(bar, e.handle.clone().sub(L), e.handle.clone().add(L));
    [1, -1].forEach((s, i) => stretch(grips[i], e.handle.clone().add(new Vector3(s * 0.12, 0, 0)), e.handle.clone().add(new Vector3(s * (l.handle.half + 0.005), 0, 0))));
  };
  return g;
}

/**
 * A skipping rope: two foam-gripped handles and the rope between them, drawn as a chain of short
 * segments that `update(props)` lays along the rope's points each frame.
 */
export function skippingRope(m: KitMaterials, n: number): Group {
  const g = new Group();
  const handles = [0, 1].map(() => {
    const h = new Group();
    const grip = new Mesh(new CylinderGeometry(ROPE_HANDLE.r, ROPE_HANDLE.r * 0.85, ROPE_HANDLE.half * 2, 16), m.rubber);
    h.add(shadowed(grip));
    for (const e of [-1, 1]) {
      const cap = new Mesh(new CylinderGeometry(ROPE_HANDLE.r * 0.9, ROPE_HANDLE.r * 0.9, 0.012, 16), m.frame);
      cap.position.y = e * (ROPE_HANDLE.half + 0.006);
      h.add(shadowed(cap));
    }
    g.add(h);
    return h;
  });
  const segs = Array.from({ length: n }, () => stretchRod(m.steel, 0.004));
  g.add(...segs);
  g.userData.update = (props: PropState) => {
    const r = props.jumpRope;
    if (!r) return;
    r.handles.forEach((hd, i) => {
      handles[i].position.copy(hd.at);
      handles[i].quaternion.setFromUnitVectors(UP, hd.axis.clone().normalize());
    });
    segs.forEach((c, k) => { if (r.rope[k + 1]) stretch(c, r.rope[k], r.rope[k + 1]); });
  };
  return g;
}

/**
 * A treadmill: a deck on a low frame with side rails, the belt (its cross markings run back with
 * it, `update(props)`), a motor hood at the front, and uprights to a console with handrails.
 */
export function treadmill(m: KitMaterials, l: NonNullable<KitLayout['treadmill']>): Group {
  const g = new Group();
  const len = l.z1 - l.z0, zc = (l.z0 + l.z1) / 2, half = l.width / 2;
  // The frame and the side rails, the belt's top just above them.
  g.add(tube(m.frame, l.width + 0.16, l.deckY - 0.05, len + 0.1, 0, (l.deckY - 0.05) / 2 + 0.01, zc));
  for (const x of [-1, 1]) g.add(tube(m.frame, 0.07, 0.035, len + 0.1, x * (half + 0.045), l.deckY + 0.004, zc));
  g.add(tube(m.rubber, l.width, 0.03, len, 0, l.deckY - 0.015, zc));
  for (const z of [l.z0 + 0.05, l.z1 - 0.05]) for (const x of [-1, 1]) g.add(tube(m.rubber, 0.08, 0.012, 0.08, x * (half + 0.03), 0.006, z));
  // The belt's markings: thin strips across, a fixed spacing apart, moving back with the belt.
  const gap = 0.16, n = Math.floor(len / gap);
  const strips = Array.from({ length: n }, () => tube(m.frame, l.width - 0.04, 0.002, 0.01, 0, l.deckY + 0.001, 0));
  g.add(...strips);
  // The motor hood, the uprights and the console with its handrails.
  const hood = l.z1 + 0.14;
  g.add(tube(m.frame, l.width + 0.16, 0.14, 0.3, 0, l.deckY + 0.02, hood));
  const top = new Vector3(0, 1.2, l.z1 + 0.28);
  for (const x of [-1, 1]) {
    g.add(strut(m.frame, new Vector3(x * (half + 0.05), l.deckY + 0.05, hood + 0.1), new Vector3(x * (half + 0.03), top.y - 0.05, top.z), 0.05));
    g.add(strut(m.steel, new Vector3(x * (half + 0.04), 1.0, top.z - 0.02), new Vector3(x * (half + 0.04), 1.0, top.z - 0.3), 0.03));
    g.add(strut(m.steel, new Vector3(x * (half + 0.04), 1.0, top.z - 0.3), new Vector3(x * (half + 0.04), 0.93, top.z - 0.34), 0.03));
  }
  const console_ = new Group();
  console_.add(tube(m.frame, l.width + 0.12, 0.2, 0.06, 0, 0, 0));
  console_.add(tube(m.rubber, l.width - 0.1, 0.13, 0.004, 0, 0.01, -0.031));
  console_.position.copy(top);
  console_.rotation.x = 0.5;
  g.add(console_);
  g.userData.update = (props: PropState) => {
    const b = props.treadmill?.belt ?? 0;
    strips.forEach((st, k) => {
      const z = l.z1 - ((k * gap + b) % (n * gap)) - 0.02;
      st.position.z = z;
    });
  };
  g.userData.update({ treadmill: { belt: 0 } });
  return g;
}
