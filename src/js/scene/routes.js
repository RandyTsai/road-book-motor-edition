/**
 * Route tubes. The selected variant is drawn in red, or coloured per road when "道路分段" is on;
 * the other return variant is a thin grey tube. In layered mode the route is laid on the slab tops
 * (rolling max over ±0.7 km so it doesn't zig-zag at level boundaries) and drawn on top of everything.
 */
import * as THREE from 'three';
import { world, disposeTree } from './renderer.js';
import { D, ROUTE_PTS } from '../core/data.js';
import { S, vis } from '../core/state.js';
import { X, Z, E, samp } from '../core/geo.js';
import { STEP, levelTop, yOf, elevAt } from '../core/heights.js';

/** Road colours by route number (u = urban). */
const ROAD_COLOR = { 3: 0x2f7fd8, 7: 0xe2482b, 9: 0x8e44ad, 2: 0x0e9aa7, '2丙': 0x2e9d5b, 106: 0xe08a00, '106乙': 0xc2569b, u: 0x7b8494 };
export const roadColor = (r) => ROAD_COLOR[r[3] || 'u'] ?? ROAD_COLOR.u;
export const roadCss = (r) => '#' + roadColor(r).toString(16).padStart(6, '0');

const mainMat = new THREE.MeshStandardMaterial({ color: 0xe2482b, emissive: 0x5a1206, metalness: 0.3, roughness: 0.35 });
const altMat = new THREE.MeshBasicMaterial({ color: 0x5b6470, transparent: true, opacity: 0.45 });
const segMats = {};
const segMat = (c) =>
  segMats[c] ||
  (segMats[c] = new THREE.MeshStandardMaterial({
    color: c,
    emissive: new THREE.Color(c).multiplyScalar(0.3),
    metalness: 0.3,
    roughness: 0.35,
  }));

const tubes = {};

/** Polyline path (layered mode) or smooth curve (realistic mode) through points. */
export function pathThrough(V) {
  if (S.mode !== 'layer') return new THREE.CatmullRomCurve3(V, false, 'centripetal');
  const cp = new THREE.CurvePath();
  for (let i = 1; i < V.length; i++) cp.add(new THREE.LineCurve3(V[i - 1], V[i]));
  return cp;
}

/** Scene heights for route points in the current mode. */
export function heightsFor(pts) {
  if (S.mode !== 'layer') return pts.map((p) => yOf(elevAt(p.lon, p.lat)));
  const lv = pts.map((p) => {
    const e = elevAt(p.lon, p.lat);
    return e < 1 ? -1 : Math.floor(e / STEP);
  });
  return pts.map((p, i) => {
    let m = lv[i];
    for (let j = i - 1; j >= 0 && p.km - pts[j].km < 0.7; j--) m = Math.max(m, lv[j]);
    for (let j = i + 1; j < pts.length && pts[j].km - p.km < 0.7; j++) m = Math.max(m, lv[j]);
    return m < 0 ? 0 : levelTop(m);
  });
}

export function buildRoutes() {
  const layered = S.mode === 'layer';
  for (const v in ROUTE_PTS) {
    if (tubes[v]) {
      world.remove(tubes[v]);
      disposeTree(tubes[v]);
    }
    const main = v === S.variant;
    // the alternative variant only needs its own return leg
    const pts = main ? ROUTE_PTS[v] : ROUTE_PTS[v].filter((p) => p.km >= D.bkm - 0.5);
    const ys = heightsFor(pts);
    const V = pts.map((p, i) => new THREE.Vector3(X(p.lon), ys[i] + (layered ? 0.05 : 0.09), Z(p.lat)));
    const curve = pathThrough(V);
    const segments = layered ? Math.min(6000, V.length * 2) : main ? 4200 : 900;
    let obj;
    if (main && vis.roads) {
      obj = new THREE.Group();
      const kms = pts.map((p) => p.km);
      for (const r of D.roads[v]) {
        const i0 = kms.findIndex((k) => k >= r[0]);
        const i1 = kms.findIndex((k) => k > r[1]);
        const a0 = Math.max(0, i0 - 1);
        const a1 = i1 < 0 ? V.length - 1 : i1;
        if (a1 - a0 < 1) continue;
        const n = Math.max(8, Math.round((segments * (a1 - a0)) / V.length));
        obj.add(new THREE.Mesh(new THREE.TubeGeometry(pathThrough(V.slice(a0, a1 + 1)), n, 0.14, 6, false), segMat(roadColor(r))));
      }
    } else {
      obj = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, main ? 0.13 : 0.07, 6, false), main ? mainMat : altMat);
    }
    obj.visible = !!vis.route && (main || !!vis.alt);
    obj.traverse((x) => (x.renderOrder = layered ? 10 : 0));
    world.add(obj);
    tubes[v] = obj;
  }
  for (const m of [mainMat, altMat, ...Object.values(segMats)]) {
    m.depthTest = !layered; // layered mode: route always on top, like the reference
    m.needsUpdate = true;
  }
}

/** Show/hide according to the layer toggles. */
export function updateRouteVisibility() {
  for (const v in tubes) tubes[v].visible = !!vis.route && (v === S.variant || !!vis.alt);
}

/** Interpolated position on the selected route at km → {lon, lat, e} */
export function atKm(km) {
  const P = ROUTE_PTS[S.variant];
  let i = P.findIndex((p) => p.km >= km);
  if (i <= 0) i = 1;
  const a = P[i - 1];
  const b = P[i] || a;
  const t = b.km > a.km ? (km - a.km) / (b.km - a.km) : 0;
  const lon = a.lon + (b.lon - a.lon) * t;
  const lat = a.lat + (b.lat - a.lat) * t;
  return { lon, lat, e: samp(E, lon, lat) };
}
