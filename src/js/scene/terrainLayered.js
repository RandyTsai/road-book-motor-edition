/**
 * Layered ("分層等高線") terrain, the model-like look from the reference app.
 *
 * For each 200 m level k:
 *   - a flat top: one big plane whose shader samples the smoothed DEM and discards below the level
 *     (this gives perfectly smooth contour outlines without building polygons)
 *   - walls: marching-squares segments of the same contour, extruded down by one slab thickness
 * Each level is a Group; the explode gap and the hover lift only move group.position.y.
 */
import * as THREE from 'three';
import { world, U } from './renderer.js';
import { roundedRect } from './plate.js';
import { G, ES, x0, z0, WX, WZ, CX, CZ, RR, rrSD, GLSL_RR } from '../core/geo.js';
import { STEP, TH, KMAX, levelTop } from '../core/heights.js';

export const layerGroup = new THREE.Group();
world.add(layerGroup);

/** Per-level hover highlight 0..1 (animated in scene/hover.js). */
export const hl = new Float32Array(KMAX);
export const levels = [];

/** DEM with everything outside the rounded map set very low, so contours close along the edge. */
const masked = new Float32Array(ES.length);
for (let j = 0; j < G.h; j++)
  for (let i = 0; i < G.w; i++) {
    const x = x0 + (i / (G.w - 1)) * WX;
    const z = z0 + (j / (G.h - 1)) * WZ;
    masked[j * G.w + i] = rrSD(x, z) < -0.15 ? ES[j * G.w + i] : -1e4;
  }

/** Marching squares at threshold `thr` → flat array [x1, z1, x2, z2, …] of contour segments. */
function contourSegments(thr) {
  const { w, h } = G;
  const out = [];
  const v = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? -1e4 : masked[j * w + i]);
  const px = (i) => x0 + (Math.max(0, Math.min(w - 1, i)) / (w - 1)) * WX;
  const pz = (j) => z0 + (Math.max(0, Math.min(h - 1, j)) / (h - 1)) * WZ;
  const lerpEdge = (ia, ja, ib, jb) => {
    const a = v(ia, ja);
    const b = v(ib, jb);
    const t = (thr - a) / (b - a);
    return [px(ia) + (px(ib) - px(ia)) * t, pz(ja) + (pz(jb) - pz(ja)) * t];
  };
  for (let j = -1; j < h; j++)
    for (let i = -1; i < w; i++) {
      const idx = (v(i, j) >= thr) | ((v(i + 1, j) >= thr) << 1) | ((v(i + 1, j + 1) >= thr) << 2) | ((v(i, j + 1) >= thr) << 3);
      if (idx === 0 || idx === 15) continue;
      const T = () => lerpEdge(i, j, i + 1, j);
      const R = () => lerpEdge(i + 1, j, i + 1, j + 1);
      const B = () => lerpEdge(i, j + 1, i + 1, j + 1);
      const L = () => lerpEdge(i, j, i, j + 1);
      const seg = (p, q) => {
        const P = p();
        const Q = q();
        out.push(P[0], P[1], Q[0], Q[1]);
      };
      switch (idx) {
        case 1:
        case 14:
          seg(L, T);
          break;
        case 2:
        case 13:
          seg(T, R);
          break;
        case 3:
        case 12:
          seg(L, R);
          break;
        case 4:
        case 11:
          seg(R, B);
          break;
        case 6:
        case 9:
          seg(T, B);
          break;
        case 7:
        case 8:
          seg(L, B);
          break;
        case 5:
          seg(L, T);
          seg(R, B);
          break; // saddle
        case 10:
          seg(T, R);
          seg(L, B);
          break; // saddle
      }
    }
  return out;
}

/** DEM as a float texture for the top shader (sampled with texelFetch + manual bilinear). */
const demTex = new THREE.DataTexture(ES, G.w, G.h, THREE.RedFormat, THREE.FloatType);
demTex.needsUpdate = true;

const topShader = /* glsl */ `
  precision highp float;
  uniform sampler2D tex;
  uniform float thr, sunI, night, hl;
  uniform vec3 col, ldir, hov;
  uniform vec2 gs;          // grid size
  uniform vec4 o;           // grid origin x,z and size
  in vec3 vW; out vec4 fc;
  ${GLSL_RR}
  float dem(vec2 p){
    vec2 f = clamp(p, vec2(0.), gs - 1.001);
    ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
    float a = texelFetch(tex, i, 0).r, b = texelFetch(tex, i + ivec2(1,0), 0).r;
    float c = texelFetch(tex, i + ivec2(0,1), 0).r, d = texelFetch(tex, i + ivec2(1,1), 0).r;
    return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  }
  void main(){
    if (rsd(vW.xz) > 0.) discard;
    float v = dem(vec2((vW.x - o.x) / o.z, (vW.z - o.y) / o.w) * (gs - 1.));
    if (v < thr) discard;                                    // below this slab
    vec3 V = normalize(cameraPosition - vW);
    vec3 H = normalize(ldir + V);
    float glow = hov.z * exp(-dot(vW.xz - hov.xy, vW.xz - hov.xy) / 22.);
    float w = fwidth(v);
    float m = abs(fract(v / 100. + .5) - .5) * 100. / max(w, 1e-3);   // faint 100 m line
    float rim = smoothstep(0., 2.2, (v - thr) / max(w, 1e-3));        // light rim at the slab edge
    vec3 c = col * (.86 + .18 * ldir.y * sunI);
    c = mix(c, c * .9, (1. - min(m / .8, 1.)) * .35);
    c = mix(c * 1.07 + .035, c, rim);
    float spec = pow(max(H.y, 0.), 70.) * (.22 + .35 * hl) * sunI;  // metallic sheen, stronger on hover
    float fres = pow(1. - max(V.y, 0.), 4.) * .1;
    c += vec3(1., .97, .92) * (spec + fres) + vec3(1., .95, .84) * (hl * .12 + glow * .10);
    c = mix(c, c * vec3(.42, .48, .66), night);
    fc = vec4(pow(max(c, 0.), vec3(1. / 2.2)), 1.);
  }`;

for (let k = 0; k < KMAX; k++) {
  const thr = k === 0 ? 1 : k * STEP;
  const grp = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(WX, WZ).rotateX(-Math.PI / 2).translate(CX, 0, CZ),
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        ...U,
        tex: { value: demTex },
        thr: { value: thr },
        col: { value: new THREE.Color() },
        hl: { value: 0 },
        gs: { value: new THREE.Vector2(G.w, G.h) },
        o: { value: new THREE.Vector4(x0, z0, WX, WZ) },
      },
      vertexShader: /* glsl */ `out vec3 vW;
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: topShader,
    }),
  );
  const segs = contourSegments(thr);
  const n = segs.length / 4;
  const wallPos = new Float32Array(n * 18);
  for (let s = 0; s < n; s++) {
    const [a, b, c, d] = [segs[s * 4], segs[s * 4 + 1], segs[s * 4 + 2], segs[s * 4 + 3]];
    wallPos.set([a, -TH, b, c, -TH, d, c, 0, d, a, -TH, b, c, 0, d, a, 0, b], s * 18);
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.BufferAttribute(wallPos, 3));
  wallGeo.computeVertexNormals();
  const wall = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({ metalness: 0.45, roughness: 0.34, side: THREE.DoubleSide }));
  grp.add(top, wall);
  layerGroup.add(grp);
  levels.push(grp);
}

/** Sea surface under the slabs. */
export const seaMat = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.25 });
const seaGeo = new THREE.ShapeGeometry(roundedRect(RR.hx, RR.hz, RR.r), 48);
seaGeo.rotateX(-Math.PI / 2);
seaGeo.translate(CX, -0.02, CZ);
layerGroup.add(new THREE.Mesh(seaGeo, seaMat));

/** Position every slab (explode gap + hover lift). */
export function setLayerHeights() {
  levels.forEach((g, k) => (g.position.y = levelTop(k) + hl[k] * 0.35));
}
