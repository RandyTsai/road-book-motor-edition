/**
 * Camera moves: preset views, fly-to-a-point, and the 2D ↔ 3D switch ("拆開成 3D / 收回成平面").
 */
import * as THREE from 'three';
import { cv, cam, controls, world, sideOpen, SIDE_W } from './renderer.js';
import { rt } from '../core/state.js';
import { store } from '../core/store.js';
import { $ } from '../core/dom.js';
import { X, Z, WX, WZ, CX, CZ } from '../core/geo.js';
import { yOf, elevAt } from '../core/heights.js';

/** Preset views: target t and camera position p (km). */
export const VIEWS = {
  all: { t: [0, 0, 2], p: [-8, 70, 70] },
  mtn: { t: [-12, 0, 10], p: [-30, 30, 45] },
  sea: { t: [30, 0, -12], p: [45, 22, 20] },
  beiyi: { t: [5, 0, -2], p: [-12, 26, 40] },
};

let fly = null; // active camera tween

/** Fit a preset to the visible area (pull back on tall/narrow screens). */
function fit(V) {
  const aspect = (cv.clientWidth - (sideOpen() ? SIDE_W : 0)) / Math.max(1, cv.clientHeight);
  const f = aspect < 1.2 ? Math.min(1.5, 1.1 / aspect) : 1;
  const t = new THREE.Vector3(...V.t);
  const p = new THREE.Vector3(...V.p);
  return [t, t.clone().add(p.sub(t).multiplyScalar(f))];
}

function tweenTo(t1, p1) {
  fly = { t0: controls.target.clone(), p0: cam.position.clone(), t1, p1, s: performance.now() };
}

export function view(name) {
  const [t, p] = fit(VIEWS[name]);
  tweenTo(t, p);
}

/** Jump instantly to a preset (used at boot). */
export function placeAt(name) {
  const [t, p] = fit(VIEWS[name]);
  cam.position.copy(p);
  controls.target.copy(t);
}

/** Fly to a lon/lat keeping the current viewing direction. */
export function flyTo(p) {
  const t = new THREE.Vector3(X(p.lon), yOf(elevAt(p.lon, p.lat)) * rt.lift, Z(p.lat));
  const off = cam.position.clone().sub(controls.target).setLength(22);
  tweenTo(t, t.clone().add(off));
}

export const is3D = () => rt.liftT > 0.5;

/** Switch between the 3D model and the flat top-down map. */
export function set3D(on, instant = false) {
  rt.liftT = on ? 1 : 0.04;
  store.set('lift3d', on);
  controls.enableRotate = on;
  controls.mouseButtons.LEFT = on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
  controls.touches.ONE = on ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN;
  $('tdbtn').textContent = on ? '收回成平面地圖' : '拆開成 3D 立體';
  $('tdhint').textContent = on ? '拖曳旋轉・滾輪縮放・右鍵平移' : '拖曳平移・滾輪縮放';
  document.body.classList.toggle('flat', !on);
  let t;
  let p;
  if (on) [t, p] = fit(VIEWS.all);
  else {
    // straight down, far enough to fit the whole map
    const aspect = Math.max(0.5, (cv.clientWidth - (sideOpen() ? SIDE_W : 0)) / Math.max(1, cv.clientHeight));
    const tan = Math.tan((19 * Math.PI) / 180); // half of the 38° fov
    const dist = Math.max((WZ + 10) / (2 * tan), (WX + 10) / (2 * tan * aspect));
    t = new THREE.Vector3(CX, 0, CZ);
    p = new THREE.Vector3(CX, dist, CZ + 0.01);
  }
  if (instant) {
    rt.lift = rt.liftT;
    world.scale.y = rt.lift;
    cam.position.copy(p);
    controls.target.copy(t);
  } else tweenTo(t, p);
}

/** Per-frame: camera tween, orbit damping and the lift animation. Skipped while the tour drives the camera. */
export function animateCamera(now) {
  if (fly) {
    const t = Math.min(1, (now - fly.s) / 900);
    const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease-in-out
    controls.target.lerpVectors(fly.t0, fly.t1, k);
    cam.position.lerpVectors(fly.p0, fly.p1, k);
    if (t >= 1) fly = null;
  }
  controls.update();
}

export function animateLift() {
  if (Math.abs(rt.lift - rt.liftT) > 1e-3) {
    rt.lift += (rt.liftT - rt.lift) * 0.12;
    if (Math.abs(rt.lift - rt.liftT) < 2e-3) rt.lift = rt.liftT;
    world.scale.y = rt.lift;
  }
}
