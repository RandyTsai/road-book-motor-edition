/**
 * Auto-placement ("自動歸位"): decide which stop a photo belongs to.
 *
 *  1. Photo has GPS  → nearest stop within 2 km; otherwise, if the photo is within 3 km of the
 *                       route, the stop nearest along the route (by km). Further away → unplaced.
 *  2. No GPS, has capture time, a ride track (GPX) is imported → the track position at that
 *                       time (within 10 min), then rule 1 as if it were GPS.
 *  2b. No GPS, has capture time, no track → where the PLANNED timetable puts the rider at
 *                       that clock time, then the stop nearest along the route.
 *  3. Neither        → unplaced; the rider assigns it by hand in 旅程相簿.
 *
 * Pure function of current state (variant, departure time) — no DOM, no storage.
 */
import { POIS, ROUTE_PTS } from '../core/data.js';
import { S, inVar, kmOf, total } from '../core/state.js';
import { clockAt } from './time.js';
import { positionAt } from './track.js';

const NEAR_STOP_KM = 2;
const NEAR_ROUTE_KM = 3;
const TIME_TOLERANCE_MIN = 90; // capture time this far outside the planned day → don't guess

/** Great-circle distance in km. */
export function distKm(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Nearest route vertex to a lon/lat → { km, d (km off route), lon, lat }. */
export function nearestOnRoute(pt) {
  let best = null;
  for (const p of ROUTE_PTS[S.variant]) {
    const d = distKm(pt, p);
    if (!best || d < best.d) best = { km: p.km, d, lon: p.lon, lat: p.lat };
  }
  return best;
}

/** Route position at a km (nearest vertex is plenty for grouping). */
function pointAtKm(km) {
  const pts = ROUTE_PTS[S.variant];
  let best = pts[0];
  for (const p of pts) if (Math.abs(p.km - km) < Math.abs(best.km - km)) best = p;
  return best;
}

/** Stop nearest along the route to a km. */
const stopNearKm = (km) => POIS.filter(inVar).reduce((a, p) => (!a || Math.abs(kmOf(p) - km) < Math.abs(kmOf(a) - km) ? p : a), null);

/** Minutes after midnight from "YYYY-MM-DDTHH:MM:SS". */
export const minutesOf = (iso) => {
  const m = /T(\d\d):(\d\d)/.exec(iso || '');
  return m ? +m[1] * 60 + +m[2] : null;
};

const NONE = { poi: null, how: 'none', km: null, lat: null, lon: null };

/** Nearest stop on the current variant by straight-line distance → {p, d}. */
function nearestStop(pt) {
  return POIS.filter(inVar).reduce((a, p) => {
    const d = distKm(pt, p);
    return !a || d < a.d ? { p, d } : a;
  }, null);
}

/** Rule 1: a known position. */
export function byPosition(pt) {
  const near = nearestStop(pt);
  const onRoute = nearestOnRoute(pt);
  let poi = null;
  if (near && near.d <= NEAR_STOP_KM) poi = near.p;
  else if (onRoute.d <= NEAR_ROUTE_KM) poi = stopNearKm(onRoute.km);
  return { poi: poi?.name ?? null, how: 'gps', km: onRoute.km, lat: pt.lat, lon: pt.lon };
}

/** Rule 2b: a clock time against the planned timetable. */
export function byTimetable(tod) {
  let best = null;
  for (let km = 0; km <= total(); km += 0.5) {
    const diff = Math.abs(clockAt(km) - tod);
    if (!best || diff < best.diff) best = { km, diff };
  }
  if (best.diff > TIME_TOLERANCE_MIN) return NONE;
  const p = pointAtKm(best.km);
  return { poi: stopNearKm(best.km)?.name ?? null, how: 'time', km: best.km, lat: p.lat, lon: p.lon };
}

/**
 * @param {{lat?:number, lon?:number, time?:string}} info  from readExif()
 * @param {object} [track]  the imported ride track, if any (model/track.js)
 * @returns {{poi:string|null, how:'gps'|'track'|'time'|'none', km:number|null, lat:number|null, lon:number|null}}
 */
export function placePhoto(info, track) {
  if (info.lat != null && info.lon != null) return byPosition(info);
  const at = track && positionAt(track, info.time);
  if (at) return { ...byPosition(at), how: 'track' };
  const tod = minutesOf(info.time);
  return tod == null ? NONE : byTimetable(tod);
}
