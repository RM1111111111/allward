/**
 * Gym equipment built to real sizes (metres), for the 3D demonstrations.
 *
 * Plain three.js solids with metal, rubber and upholstery finishes; no imported
 * art. Each builder returns a Group positioned in world space.
 */
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, Material, Mesh,
  MeshStandardMaterial, Shape, Vector2,
} from 'three';
import { BAR, PAD, RACK } from './clips/benchPress';

export interface KitColours { steel: string; frame: string; plate: string; pad: string; rubber: string }

export function kitMaterials(c: KitColours) {
  return {
    steel: new MeshStandardMaterial({ color: new Color(c.steel), roughness: 0.32, metalness: 0.55 }),
    frame: new MeshStandardMaterial({ color: new Color(c.frame), roughness: 0.5, metalness: 0.25 }),
    plate: new MeshStandardMaterial({ color: new Color(c.plate), roughness: 0.62, metalness: 0.1 }),
    pad: new MeshStandardMaterial({ color: new Color(c.pad), roughness: 0.78, metalness: 0 }),
    rubber: new MeshStandardMaterial({ color: new Color(c.rubber), roughness: 0.9, metalness: 0 }),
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
function plateGeometry(): BufferGeometry {
  const R = BAR.plateR, t = 0.045, hub = 0.026;
  const pts = [
    [hub, -t / 2], [0.07, -t / 2], [0.075, -t * 0.3], [R - 0.03, -t * 0.3], [R - 0.022, -t / 2], [R - 0.004, -t / 2],
    [R, -t / 2 + 0.004], [R, t / 2 - 0.004], [R - 0.004, t / 2], [R - 0.022, t / 2], [R - 0.03, t * 0.3], [0.075, t * 0.3],
    [0.07, t / 2], [hub, t / 2],
  ].map(([r, y]) => new Vector2(r, y));
  const g = new LatheGeometry(pts, 64);
  g.rotateZ(Math.PI / 2);
  return g;
}

/** Olympic barbell with one plate and a collar on each side, centred at the origin along x. */
export function barbell(m: KitMaterials): Group {
  const g = new Group();
  g.add(xCyl(m.steel, BAR.r, -BAR.collar, BAR.collar, 24));
  const plate = plateGeometry();
  for (const s of [-1, 1]) {
    const c0 = s * BAR.collar;
    g.add(xCyl(m.steel, 0.038, c0, c0 + s * 0.03));            // inner collar
    g.add(xCyl(m.steel, BAR.sleeveR, c0 + s * 0.03, s * BAR.half)); // sleeve
    const p = shadowed(new Mesh(plate, m.plate));
    p.position.x = c0 + s * (0.03 + 0.0235);
    g.add(p);
    g.add(xCyl(m.rubber, 0.04, c0 + s * 0.077, c0 + s * 0.105));  // clamp collar
  }
  return g;
}

/** An upholstered pad: a rounded slab, `w` wide, `len` long (along z), `h` thick. */
function pad(mat: Material, w: number, len: number, h: number): Mesh {
  const r = 0.025;
  const s = new Shape();
  s.moveTo(-w / 2 + r, 0);
  s.lineTo(w / 2 - r, 0); s.quadraticCurveTo(w / 2, 0, w / 2, r);
  s.lineTo(w / 2, h - r); s.quadraticCurveTo(w / 2, h, w / 2 - r, h);
  s.lineTo(-w / 2 + r, h); s.quadraticCurveTo(-w / 2, h, -w / 2, h - r);
  s.lineTo(-w / 2, r); s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
  const bevel = 0.012;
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
    g.add(tube(m.frame, s, top, s, x, top / 2, RACK.z));
    // Peg holes down the front of the upright.
    for (let y = 0.7; y < top - 0.05; y += 0.075) {
      const hole = new Mesh(new CylinderGeometry(0.008, 0.008, 0.004, 12), m.rubber);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(x, y, RACK.z + s / 2 + 0.001);
      g.add(hole);
    }
    // J-hook: a plate bolted to the upright with a lip in front.
    g.add(tube(m.steel, 0.07, 0.11, 0.012, x, hookY + 0.02, RACK.z + s / 2 + 0.006));
    g.add(tube(m.steel, 0.07, 0.012, 0.075, x, hookY - 0.03, RACK.z + s / 2 + 0.04));
    g.add(tube(m.steel, 0.07, 0.045, 0.012, x, hookY - 0.012, RACK.z + s / 2 + 0.075));
    g.add(tube(m.rubber, 0.05, 0.04, 0.05, x, 0.02, RACK.z));
  }
  return g;
}

export function disposeGroup(g: Group) {
  g.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
}
