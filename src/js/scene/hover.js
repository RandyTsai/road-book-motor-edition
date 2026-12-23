/**
 * Pointer highlight. Casts the pointer ray against horizontal planes (cheap — no mesh raycast):
 *  - realistic: one plane at mid height → glow position
 *  - layered: from the top slab down, the first slab whose DEM covers the hit point → that slab lifts and brightens
 */
import * as THREE from 'three';
import { cv, cam, U } from './renderer.js';
import { hl, levels, setLayerHeights } from './terrainLayered.js';
import { S, rt } from '../core/state.js';
import { ES, samp, rrSD, toLonLat } from '../core/geo.js';
import { STEP, KMAX, levelTop } from '../core/heights.js';

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let target = 0; // glow strength target
let hoverK = -1; // hovered slab

cv.addEventListener('pointermove', (e) => {
  if (e.buttons) {
    target = 0;
    return;
  }
  const r = cv.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const o = ray.ray.origin;
  const d = ray.ray.direction;
  const hit = (y) => {
    const t = (y - o.y) / d.y;
    return t > 0 ? [o.x + d.x * t, o.z + d.z * t] : null;
  };
  hoverK = -1;
  let pt = null;
  if (S.mode === 'layer') {
    for (let k = KMAX - 1; k >= 0; k--) {
      const p = hit((levelTop(k) + hl[k] * 0.35) * rt.lift);
      if (!p || rrSD(p[0], p[1]) > 0) continue;
      if (samp(ES, ...toLonLat(p[0], p[1])) >= (k ? k * STEP : 1)) {
        hoverK = k;
        pt = p;
        break;
      }
    }
    if (!pt) pt = hit(0);
  } else pt = hit(0.6 * rt.lift);
  if (pt && rrSD(pt[0], pt[1]) < 0) {
    U.hov.value.x = pt[0];
    U.hov.value.y = pt[1];
    target = 1;
  } else target = 0;
});
cv.addEventListener('pointerleave', () => {
  target = 0;
  hoverK = -1;
});

/** Called every frame: ease the glow and the hovered slab. */
export function animateHover() {
  U.hov.value.z += (target - U.hov.value.z) * 0.15;
  if (S.mode !== 'layer') return;
  let changed = false;
  for (let k = 0; k < KMAX; k++) {
    const t = k === hoverK ? 1 : 0;
    if (Math.abs(hl[k] - t) > 1e-3) {
      hl[k] += (t - hl[k]) * 0.18;
      changed = true;
      levels[k].children[0].material.uniforms.hl.value = hl[k];
      levels[k].children[1].material.emissive.setScalar(hl[k] * 0.08);
    }
  }
  if (changed) setLayerHeights();
}
