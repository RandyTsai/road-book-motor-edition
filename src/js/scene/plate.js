/**
 * The metal base plate under the map (rounded corners + bevel). Not part of `world`, so it keeps
 * its thickness when the map is flattened to 2D.
 */
import * as THREE from 'three';
import { scene } from './renderer.js';
import { CX, CZ, RR } from '../core/geo.js';

/** Rounded rectangle centred on the origin (used for the plate, the sea and the layered base). */
export function roundedRect(hx, hz, r) {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hz);
  s.lineTo(hx - r, -hz);
  s.quadraticCurveTo(hx, -hz, hx, -hz + r);
  s.lineTo(hx, hz - r);
  s.quadraticCurveTo(hx, hz, hx - r, hz);
  s.lineTo(-hx + r, hz);
  s.quadraticCurveTo(-hx, hz, -hx, hz - r);
  s.lineTo(-hx, -hz + r);
  s.quadraticCurveTo(-hx, -hz, -hx + r, -hz);
  return s;
}

export const plateMat = new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.28 });

const FRAME = 1.6; // how far the plate extends beyond the map (km)
const geo = new THREE.ExtrudeGeometry(roundedRect(RR.hx + FRAME, RR.hz + FRAME, RR.r + FRAME), {
  depth: 1.1,
  bevelEnabled: true,
  bevelThickness: 0.35,
  bevelSize: 0.5,
  bevelSegments: 4,
  curveSegments: 28,
});
geo.rotateX(-Math.PI / 2);
geo.translate(CX, -1.5, CZ);
scene.add(new THREE.Mesh(geo, plateMat));
