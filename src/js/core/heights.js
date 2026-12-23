/**
 * Converting an elevation (metres) to a scene height, for whichever terrain mode is active.
 *  - realistic: elevation × exaggeration
 *  - layered:   each 200 m band is a flat slab; slab k's top sits at levelTop(k)
 */
import { S } from './state.js';
import { E, ES, samp } from './geo.js';

/** Contour step of the layered mode, metres. */
export const STEP = 200;
/** Thickness of one slab in scene units (200 m × 2.5 exaggeration). */
export const TH = (STEP / 1000) * 2.5;

/** Highest slab index. */
let maxE = 0;
for (const v of ES) if (v > maxE) maxE = v;
export const KMAX = Math.ceil(maxE / STEP);

/** Top of slab k, including the explode gap. */
export const levelTop = (k) => (k + 1) * TH + k * S.gap;

/** Elevation at lon/lat from the DEM the current mode draws. */
export const elevAt = (lon, lat) => samp(S.mode === 'layer' ? ES : E, lon, lat);

/** Scene y (before the 2D/3D lift is applied) for an elevation. */
export function yOf(e) {
  if (S.mode === 'real') return (Math.max(e, -40) / 1000) * S.ex;
  if (e < 1) return 0;
  return levelTop(Math.floor(e / STEP));
}
