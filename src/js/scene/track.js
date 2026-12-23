/**
 * The imported ride track (實際軌跡) drawn as a dark teal tube next to the planned red route,
 * so the two can be compared. Uses the same height logic as the route (routes.js).
 */
import * as THREE from 'three';
import { world, disposeTree } from './renderer.js';
import { S, vis } from '../core/state.js';
import { X, Z } from '../core/geo.js';
import { heightsFor, pathThrough } from './routes.js';

const mat = new THREE.MeshStandardMaterial({ color: 0x0b7285, emissive: 0x032a31, metalness: 0.2, roughness: 0.4 });
let tube = null;

/** (Re)build the tube for a track, or remove it when track is null. */
export function buildTrack(track) {
  if (tube) {
    world.remove(tube);
    disposeTree(tube);
    tube = null;
  }
  if (!track || track.pts.length < 2) return;
  const layered = S.mode === 'layer';
  // a ride can have tens of thousands of points; ~3000 is plenty for the tube
  const step = Math.max(1, Math.ceil(track.pts.length / 3000));
  const pts = track.pts.filter((_, i) => i % step === 0 || i === track.pts.length - 1);
  const ys = heightsFor(pts);
  // slightly above the planned route so both stay visible where they overlap
  const V = pts.map((p, i) => new THREE.Vector3(X(p.lon), ys[i] + (layered ? 0.08 : 0.16), Z(p.lat)));
  tube = new THREE.Mesh(new THREE.TubeGeometry(pathThrough(V), Math.min(6000, V.length * 2), 0.09, 6, false), mat);
  tube.renderOrder = layered ? 11 : 0;
  mat.depthTest = !layered;
  mat.needsUpdate = true;
  tube.visible = !!vis.track;
  world.add(tube);
}

export function updateTrackVisibility() {
  if (tube) tube.visible = !!vis.track;
}
