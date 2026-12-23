/**
 * Geography: DEM decoding, sampling and the lon/lat → scene coordinate transform.
 *
 * Scene units are kilometres. x grows east, z grows south, y is up.
 * The map is clipped to a rounded rectangle (RR) so it sits nicely on the base plate.
 */
import { D } from './data.js';

export const G = D.grid; // { w, h, W, E, S, N, b64 }
const KX = 101.06; // km per degree of longitude at ~24.84°N
const KY = 110.9; // km per degree of latitude
const LON0 = 121.64;
const LAT0 = 24.84;

export const X = (lon) => (lon - LON0) * KX;
export const Z = (lat) => -(lat - LAT0) * KY;
export const toLonLat = (x, z) => [x / KX + LON0, -z / KY + LAT0];

/** Raw DEM in metres (Int16, row 0 = north). */
const raw = Uint8Array.from(atob(G.b64), (c) => c.charCodeAt(0));
export const E = new Int16Array(raw.buffer);

/** Smoothed DEM (separable 7-tap blur) – gives the layered mode its soft contour outlines. */
export const ES = new Float32Array(E.length);
(function blur() {
  const { w, h } = G;
  const tmp = new Float32Array(E.length);
  const k = [1, 4, 7, 9, 7, 4, 1];
  const sum = 33;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let a = 0;
      for (let q = -3; q <= 3; q++) a += E[j * w + Math.min(w - 1, Math.max(0, i + q))] * k[q + 3];
      tmp[j * w + i] = a / sum;
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let a = 0;
      for (let q = -3; q <= 3; q++) a += tmp[Math.min(h - 1, Math.max(0, j + q)) * w + i] * k[q + 3];
      ES[j * w + i] = a / sum;
    }
})();

/** Bilinear sample of a DEM array at lon/lat. */
export function samp(A, lon, lat) {
  const fx = ((lon - G.W) / (G.E - G.W)) * (G.w - 1);
  const fy = ((G.N - lat) / (G.N - G.S)) * (G.h - 1);
  const i = Math.max(0, Math.min(G.w - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(G.h - 2, Math.floor(fy)));
  const a = fx - i;
  const b = fy - j;
  const g = (x, y) => A[y * G.w + x];
  return g(i, j) * (1 - a) * (1 - b) + g(i + 1, j) * a * (1 - b) + g(i, j + 1) * (1 - a) * b + g(i + 1, j + 1) * a * b;
}

/** Grid extents in scene space. */
export const x0 = X(G.W);
export const z0 = Z(G.N);
export const WX = X(G.E) - x0;
export const WZ = Z(G.S) - z0;
export const CX = x0 + WX / 2;
export const CZ = z0 + WZ / 2;

/** Rounded-rectangle map area: half sizes and corner radius (km). */
export const RR = { hx: WX / 2 - 1.5, hz: WZ / 2 - 1.5, r: 0.9 };

/** Signed distance to the rounded rectangle (negative = inside). */
export function rrSD(x, z) {
  const qx = Math.abs(x - CX) - RR.hx + RR.r;
  const qz = Math.abs(z - CZ) - RR.hz + RR.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RR.r;
}

/** Same signed distance in GLSL (uniform rr = vec4(CX, CZ, hx, hz)). */
export const GLSL_RR = `uniform vec4 rr;
float rsd(vec2 p){vec2 q=abs(p-rr.xy)-rr.zw+${RR.r.toFixed(2)};return length(max(q,0.))+min(max(q.x,q.y),0.)-${RR.r.toFixed(2)};}`;
