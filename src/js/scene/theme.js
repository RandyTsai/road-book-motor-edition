/**
 * Applies the selected colour scheme to every material and to the page (data-pal on <html>).
 */
import * as THREE from 'three';
import { U } from './renderer.js';
import { PALETTES } from './palettes.js';
import { plateMat } from './plate.js';
import { BANDS, skirtMat } from './terrainReal.js';
import { levels, seaMat } from './terrainLayered.js';
import { S } from '../core/state.js';
import { store } from '../core/store.js';
import { KMAX } from '../core/heights.js';

export const palette = () => PALETTES[S.pal] || PALETTES.sun;

/** Layered slab colour for level k (lerp between the palette's low and high tint). */
export function tintOf(k) {
  const p = palette();
  return new THREE.Color(p.tint[0]).lerp(new THREE.Color(p.tint[1]), Math.min(1, k / (KMAX - 1)));
}

export function applyPalette() {
  if (!PALETTES[S.pal]) S.pal = 'sun';
  const p = palette();
  p.bands.forEach((h, i) => BANDS[i].set(h));
  U.water.value.set(p.water);
  plateMat.color.set(p.plate);
  skirtMat.color.set(p.edge);
  seaMat.color.set(p.water);
  levels.forEach((g, k) => {
    const c = tintOf(k);
    g.children[0].material.uniforms.col.value.copy(c); // top
    g.children[1].material.color.copy(c).multiplyScalar(0.9); // wall
  });
  document.documentElement.dataset.pal = S.pal;
  store.set('pal', S.pal);
  document.querySelectorAll('#pal button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === S.pal));
}
