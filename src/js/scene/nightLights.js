/**
 * Warm points at every OSM shop/restaurant/fuel location — they read as town lights after sunset.
 */
import * as THREE from 'three';
import { world } from './renderer.js';
import { D } from '../core/data.js';
import { X, Z, rrSD } from '../core/geo.js';
import { yOf, elevAt } from '../core/heights.js';

const buf = new Float32Array(D.lights.length * 3);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(buf, 3));

export const lightsMat = new THREE.PointsMaterial({
  color: 0xffc86b,
  size: 2.8,
  sizeAttenuation: false,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});
world.add(new THREE.Points(geo, lightsMat));

/** Re-place the lights on the terrain (after mode / exaggeration changes). */
export function placeLights() {
  D.lights.forEach(([lon, lat], i) => {
    const x = X(lon);
    const z = Z(lat);
    buf[i * 3] = x;
    buf[i * 3 + 1] = rrSD(x, z) < 0 ? yOf(elevAt(lon, lat)) + 0.06 : -50; // hide points outside the map
    buf[i * 3 + 2] = z;
  });
  geo.attributes.position.needsUpdate = true;
}
