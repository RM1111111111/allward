/**
 * The figure's skin: a smooth pale finish with the worked muscles painted in
 * (crisp edges drawn per pixel), dark athletic shorts and soft shading in the
 * creases between muscles. Shared by every demonstration.
 */
import { Color, MeshStandardMaterial } from 'three';
import type { Tone } from '../demoRig';
import type { HumanModel } from '../human/humanData';
import type { Muscle } from '../guides';

export type Palette = Record<Tone, string>;

export function maskOf(m: HumanModel, list: Muscle[]): Float32Array {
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

/** Muscle paint can be faded out (0) or shown (1) without rebuilding anything. */
export interface BodyMaterial extends MeshStandardMaterial { userData: { show: { value: number } } }

export function bodyMaterial(p: Palette): BodyMaterial {
  const mat = new MeshStandardMaterial({ color: new Color(p.body), roughness: 0.48, metalness: 0 });
  const uShorts = { value: new Color(p.shorts) }, uWork = { value: new Color(p.work).multiplyScalar(0.86) }, uHelp = { value: new Color(p.work2).multiplyScalar(0.92) };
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
float edgeOf(float v) { float w = fwidth(v) * 1.1 + 1e-4; return smoothstep(0.5 - w, 0.5 + w, v); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float shorts = edgeOf(vShorts);
float work = edgeOf(vWork) * uShow;
float help = edgeOf(vHelp) * (1.0 - work) * uShow;
diffuseColor.rgb = mix(diffuseColor.rgb, uHelp, help);
diffuseColor.rgb = mix(diffuseColor.rgb, uWork, work);
// The shorts stay on top; a worked muscle under them tints the fabric.
vec3 cloth = mix(uShorts, uWork, 0.42 * work + 0.22 * help);
diffuseColor.rgb = mix(diffuseColor.rgb, cloth, shorts);
// A fine darker seam round each highlighted muscle, for definition.
float seam = max(1.0 - abs(vWork - 0.5) / (fwidth(vWork) * 1.4 + 1e-4), 0.0) * step(0.02, vWork);
seam *= (1.0 - shorts) * uShow;
seam = max(seam, max(1.0 - abs(vHelp - 0.5) / (fwidth(vHelp) * 1.4 + 1e-4), 0.0) * step(0.02, vHelp) * (1.0 - work) * (1.0 - shorts) * uShow);
diffuseColor.rgb *= (1.0 - 0.28 * seam) * mix(1.0, vAo, 0.9 + 0.1 * shorts);`);
  };
  return mat as BodyMaterial;
}

