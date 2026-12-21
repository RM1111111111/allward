/**
 * The figure's skin: a matte light-grey anatomical finish with the worked
 * muscles tinted in, black athletic shorts and soft shading in the creases
 * between muscles. Shared by every demonstration.
 */
import { Color, MeshStandardMaterial } from 'three';
import type { Tone } from '../demoRig';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';

export type Palette = Record<Tone, string>;

/** Muscles that come in a left and a right one (limbs and shoulders), as opposed to the trunk's. */
const PAIRED: ReadonlySet<Muscle> = new Set<Muscle>([
  'glutes', 'quads', 'hamstrings', 'adductors', 'calves', 'hipFlexors', 'biceps', 'triceps', 'forearms', 'frontDelts', 'sideDelts', 'rearDelts',
  // The back's muscles each come as a left and a right one too: a one-arm pull works its own side's.
  'lats', 'upperBack', 'traps',
]);

/**
 * How much each vertex belongs to the listed muscles (0–1). With `side` (1 = the figure's
 * left), paired muscles are taken from that side only, fading out across the midline.
 */
export function maskOf(m: HumanModel, list: Muscle[], side?: 1 | -1): Float32Array {
  const out = new Float32Array(m.vertices);
  for (const name of list) {
    const r = m.muscles[name];
    if (!r) continue;
    const oneSide = side !== undefined && PAIRED.has(name);
    for (let i = 0; i < r.index.length; i++) {
      let v = r.value[i] / 255;
      if (oneSide) v *= Math.min(1, Math.max(0, (m.positions[r.index[i] * 3] * side + 0.3) / 0.6));
      if (v > out[r.index[i]]) out[r.index[i]] = v;
    }
  }
  return out;
}

/** Muscle paint can be faded out (0) or shown (1) without rebuilding anything. */
export interface BodyMaterial extends MeshStandardMaterial { userData: { show: { value: number } } }

/**
 * Matte light-grey mannequin finish. The highlighted muscles are tinted into the
 * surface (so the lighting, creases and contours still show through) with a soft
 * edge that follows each muscle's outline; no outline, no glow. The shorts are a
 * dark, slightly rougher fabric; the worked muscles under them show through, a shade deeper.
 */
export function bodyMaterial(p: Palette): BodyMaterial {
  const mat = new MeshStandardMaterial({ color: new Color(p.body), roughness: 0.68, metalness: 0 });
  const uShorts = { value: new Color(p.shorts) }, uWork = { value: new Color(p.work) }, uHelp = { value: new Color(p.work2) };
  const uShow = { value: 1 };
  mat.userData.show = uShow;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uShow = uShow;
    sh.uniforms.uShorts = uShorts; sh.uniforms.uWork = uWork; sh.uniforms.uHelp = uHelp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aAo; attribute float aShorts; attribute float aWork; attribute float aHelp;
varying float vAo; varying float vShorts; varying float vWork; varying float vHelp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vAo = aAo; vShorts = aShorts; vWork = aWork; vHelp = aHelp;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 uShorts; uniform vec3 uWork; uniform vec3 uHelp; uniform float uShow;
varying float vAo; varying float vShorts; varying float vWork; varying float vHelp;
float crisp(float v) { float w = fwidth(v) * 1.1 + 1e-4; return smoothstep(0.5 - w, 0.5 + w, v); }
// A muscle's tint fades in over the outer part of its region: a soft but definite border.
float soft(float v) { return smoothstep(0.36, 0.58, v); }
float vShortsMix;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float shorts = crisp(vShorts);
vShortsMix = shorts;
float work = soft(vWork) * uShow;
float help = soft(vHelp) * (1.0 - work) * uShow;
diffuseColor.rgb = mix(diffuseColor.rgb, uHelp, help * 0.85);
diffuseColor.rgb = mix(diffuseColor.rgb, uWork, work * 0.88);
// Muscles under the shorts (the glutes above all) show through the fabric, a shade deeper
// than on skin, so they still read as clothing while the working muscle stays visible.
vec3 fabric = mix(uShorts, mix(uShorts, uHelp, 0.55), help);
fabric = mix(fabric, mix(uShorts, uWork, 0.72), work);
diffuseColor.rgb = mix(diffuseColor.rgb, fabric, shorts);
// Baked crease shading: muscle separations read under any light.
diffuseColor.rgb *= mix(1.0, vAo, 0.95);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.9, vShortsMix);`);
  };
  return mat as BodyMaterial;
}
