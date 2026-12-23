/**
 * Realistic terrain: a 440×310 height-field mesh with a custom shader
 * (elevation colour bands, 100 m / 500 m contour lines, hill shading, specular sheen,
 * pointer glow and night tint). A "skirt" closes the rounded edge.
 */
import * as THREE from 'three';
import { world, U } from './renderer.js';
import { S } from '../core/state.js';
import { G, E, samp, WX, WZ, CX, CZ, rrSD, toLonLat, GLSL_RR } from '../core/geo.js';

/** The 8 band colours (filled by scene/theme.js from the palette). */
export const BANDS = Array.from({ length: 8 }, () => new THREE.Color());

const geo = new THREE.PlaneGeometry(WX, WZ, G.w - 1, G.h - 1);
geo.rotateX(-Math.PI / 2);
geo.translate(CX, 0, CZ);
const pos = geo.attributes.position;
const elev = new Float32Array(G.w * G.h);
for (let k = 0; k < elev.length; k++) elev[k] = E[k];
geo.setAttribute('elev', new THREE.BufferAttribute(elev, 1));

export const realMat = new THREE.ShaderMaterial({
  uniforms: { ...U, lines: { value: 1 }, bands: { value: BANDS } },
  vertexShader: /* glsl */ `
    attribute float elev;
    varying float vE; varying vec3 vN; varying vec3 vW;
    void main(){
      vE = elev; vN = normal;
      vec4 w = modelMatrix * vec4(position, 1.);
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float lines, sunI, night, dark;
    uniform vec3 ldir, water, hov;
    uniform vec3 bands[8];
    varying float vE; varying vec3 vN; varying vec3 vW;
    ${GLSL_RR}
    vec3 band(float e){
      float b = floor(max(e, 0.) / 200.);
      int i = b<1.?0 : b<2.?1 : b<3.?2 : b<4.?3 : b<6.?4 : b<8.?5 : b<10.?6 : 7;
      return bands[i];
    }
    void main(){
      if (rsd(vW.xz) > 0.) discard;                       // outside the rounded map
      vec3 V = normalize(cameraPosition - vW);
      vec3 H = normalize(ldir + V);
      float glow = hov.z * exp(-dot(vW.xz - hov.xy, vW.xz - hov.xy) / 18.);  // pointer highlight
      vec3 c;
      if (vE <= 0.5) {                                     // sea
        c = water * (.88 + .12 * sunI) + pow(max(H.y, 0.), 90.) * .5 * sunI + glow * .12;
      } else {
        vec3 n = normalize(vN);
        float diff = max(dot(n, ldir), 0.);
        float spec = pow(max(dot(n, H), 0.), 48.) * (.18 + .5 * glow) * sunI;
        float fres = pow(1. - max(dot(n, V), 0.), 3.) * .12;
        c = band(vE) * (.62 + .55 * diff * sunI);
        // anti-aliased contour lines: every 100 m, darker every 500 m
        float w = fwidth(vE);
        float m = abs(fract(vE / 100. + .5) - .5) * 100. / max(w, 1e-3);
        float M = abs(fract(vE / 500. + .5) - .5) * 500. / max(w, 1e-3);
        c = mix(c, c * .72, lines * ((1. - min(m / .9, 1.)) * .35 + (1. - min(M / 1.3, 1.)) * .45));
        c += vec3(1., .97, .9) * (spec + fres) + vec3(1., .96, .86) * glow * .16;
      }
      c = mix(c, c * vec3(.42, .48, .66), night);           // dusk / night tint
      gl_FragColor = vec4(pow(max(c, 0.), vec3(1. / 2.2)), 1.);  // linear → sRGB
    }`,
});
export const realMesh = new THREE.Mesh(geo, realMat);
world.add(realMesh);

/* ---- skirt: vertical band along the rounded edge so the block looks solid from the side ---- */
const PERIM = [];
{
  const n = 720;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const dx = Math.cos(t);
    const dz = Math.sin(t);
    let lo = 0;
    let hi = 80;
    for (let k = 0; k < 30; k++) {
      const m = (lo + hi) / 2;
      if (rrSD(CX + dx * m, CZ + dz * m) < 0) lo = m;
      else hi = m;
    }
    PERIM.push([CX + dx * lo, CZ + dz * lo]);
  }
}
const skirtGeo = new THREE.BufferGeometry();
skirtGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PERIM.length * 18), 3));
export const skirtMat = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.32, side: THREE.DoubleSide });
export const skirt = new THREE.Mesh(skirtGeo, skirtMat);
world.add(skirt);

function updateSkirt() {
  const a = skirtGeo.attributes.position.array;
  const h = (x, z) => (Math.max(samp(E, ...toLonLat(x, z)), 0) / 1000) * S.ex;
  for (let i = 0; i < PERIM.length; i++) {
    const p = PERIM[i];
    const q = PERIM[(i + 1) % PERIM.length];
    const yp = h(p[0], p[1]);
    const yq = h(q[0], q[1]);
    a.set([p[0], 0, p[1], q[0], 0, q[1], q[0], yq, q[1], p[0], 0, p[1], q[0], yq, q[1], p[0], yp, p[1]], i * 18);
  }
  skirtGeo.attributes.position.needsUpdate = true;
  skirtGeo.computeVertexNormals();
}

/** Re-apply the vertical exaggeration S.ex. */
export function setRealHeights() {
  for (let k = 0; k < elev.length; k++) pos.setY(k, (Math.max(elev[k], -40) / 1000) * S.ex);
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  updateSkirt();
}
