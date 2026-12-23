/**
 * Three.js renderer, camera, controls, lights and the shared shader uniforms.
 *
 * `world` holds everything that flattens in 2D mode: its scale.y is the 2D↔3D "lift".
 * The base plate is added to `scene` directly so it keeps its thickness in 2D.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { $ } from '../core/dom.js';
import { rt } from '../core/state.js';
import { X, Z, CX, CZ, RR } from '../core/geo.js';

export const cv = $('gl');
export const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NoToneMapping;

export const scene = new THREE.Scene();
// A soft studio environment gives the metal plate / slab walls their reflections.
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

export const cam = new THREE.PerspectiveCamera(38, 1, 0.5, 1000);
export const controls = new OrbitControls(cam, cv);
Object.assign(controls, { enableDamping: true, maxPolarAngle: 1.38, minDistance: 5, maxDistance: 240, screenSpacePanning: false });

export const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.2);
export const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.6);
scene.add(hemi, sunLight);

/**
 * Uniforms shared (by reference) by the custom terrain shaders.
 * ldir/sunI/night follow the timeline (see scene/daylight.js); hov is the pointer glow (x, z, strength).
 */
export const U = {
  ldir: { value: new THREE.Vector3(-0.55, 0.7, -0.45).normalize() },
  sunI: { value: 1 },
  night: { value: 0 },
  dark: { value: 0 },
  hov: { value: new THREE.Vector3(0, 0, 0) },
  rr: { value: new THREE.Vector4(CX, CZ, RR.hx, RR.hz) },
  water: { value: new THREE.Color() },
};

/** Group that is squashed vertically in 2D mode. */
export const world = new THREE.Group();
world.scale.y = rt.lift;
scene.add(world);

/** Width the side panel covers on desktop (the camera is offset so the map centres in the free area). */
export const SIDE_W = 410;
export function sideOpen() {
  const b = document.body.classList;
  return cv.clientWidth > 900 && !b.contains('video') && !b.contains('sideclosed');
}

export function resize() {
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  const off = sideOpen() ? SIDE_W : 0;
  cam.aspect = (w + off) / h;
  if (off) cam.setViewOffset(w + off, h, off, 0, w, h);
  else cam.clearViewOffset();
  cam.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(cv);

/** Project lon/lat/height to canvas pixels → [x, y, ndcZ]. */
const v3 = new THREE.Vector3();
export function project(lon, lat, y) {
  v3.set(X(lon), y * rt.lift, Z(lat)).project(cam);
  return [((v3.x + 1) / 2) * cv.clientWidth, ((1 - v3.y) / 2) * cv.clientHeight, v3.z];
}

/** Dispose all geometries below an object. */
export const disposeTree = (o) => o.traverse((x) => x.geometry && x.geometry.dispose());
