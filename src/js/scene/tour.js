/**
 * Fly-through: the camera follows the rider along the whole route in TOUR_SEC seconds,
 * and the timeline (time, sun, night) moves with it. Optional WebM recording of the canvas.
 * window.__tour(f) renders one deterministic frame — scripts/render_video.py uses it.
 */
import * as THREE from 'three';
import { cv, cam, controls, world } from './renderer.js';
import { atKm } from './routes.js';
import { set3D, is3D } from './camera.js';
import { rt, total } from '../core/state.js';
import { X, Z } from '../core/geo.js';
import { yOf, elevAt } from '../core/heights.js';
import { $, toast } from '../core/dom.js';

/**
 * Hooks supplied by main.js so this scene module never imports ui/ or services/.
 * onKm(km): move the profile scrubber; save(name, blob, mime): store the recording.
 */
const hooks = { onKm: () => {}, save: () => {} };
export function configureTour(h) {
  Object.assign(hooks, h);
}

const TOUR_SEC = 48;
let tour = null;
let rec = null;

/** Camera pose for fraction f (0..1) of the route: behind and above the rider, looking ahead. */
function pose(f) {
  const T = total();
  const km = f * T;
  const a = atKm(km);
  const b = atKm(Math.min(T, km + 8));
  const c = atKm(Math.max(0, km - 6));
  const pa = new THREE.Vector3(X(a.lon), yOf(elevAt(a.lon, a.lat)), Z(a.lat));
  const pb = new THREE.Vector3(X(b.lon), yOf(elevAt(b.lon, b.lat)), Z(b.lat));
  const pc = new THREE.Vector3(X(c.lon), 0, Z(c.lat));
  const dir = pb.clone().sub(pc).setY(0).normalize();
  const side = new THREE.Vector3(-dir.z, 0, dir.x);
  const target = pa.clone().lerp(pb, 0.5);
  const pos = pa.clone().sub(dir.clone().multiplyScalar(26)).add(side.multiplyScalar(7));
  pos.y = Math.max(pa.y, pb.y) + 17;
  return { km, target, pos };
}

export const touring = () => !!tour;

export function startTour(record) {
  if (tour) return stopTour();
  if (!is3D()) set3D(true, true);
  tour = { s: performance.now(), pos: null, tgt: null };
  $('tourbtn').textContent = '■ 停止';
  if (!record) return;
  try {
    const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    rec = new MediaRecorder(cv.captureStream(30), { mimeType: type });
    const chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => hooks.save('moto0102_flythrough.webm', new Blob(chunks, { type: 'video/webm' }), 'video/webm');
    rec.start();
  } catch (e) {
    rec = null;
    toast('這個瀏覽器或頁面環境不允許錄影；請用下載的單檔 HTML 開啟再試。');
  }
}

export function stopTour() {
  tour = null;
  $('tourbtn').textContent = '▶ 飛越播放';
  if (rec) {
    rec.stop();
    rec = null;
  }
}

/** Per-frame step while touring (smoothed camera). */
export function stepTour(now) {
  const f = Math.min(1, (now - tour.s) / (TOUR_SEC * 1000));
  const q = pose(f);
  if (!tour.pos) {
    tour.pos = cam.position.clone();
    tour.tgt = controls.target.clone();
  }
  tour.pos.lerp(q.pos, 0.04);
  tour.tgt.lerp(q.target, 0.08);
  cam.position.copy(tour.pos);
  controls.target.copy(tour.tgt);
  cam.lookAt(tour.tgt);
  hooks.onKm(q.km);
  if (f >= 1) stopTour();
}

/** Deterministic frame for the video renderer. */
export function tourFrame(f) {
  if (rt.lift < 1) {
    rt.lift = rt.liftT = 1;
    world.scale.y = 1;
  }
  const q = pose(f);
  hooks.onKm(q.km);
  cam.position.copy(q.pos);
  controls.target.copy(q.target);
  cam.lookAt(q.target);
}
