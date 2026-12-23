/**
 * Ride tracks (騎乘紀錄): read a GPX file and compare it with the plan.
 *
 * A GPX file (Strava, Garmin, OsmAnd…) is XML with a long list of points:
 *   <trkpt lat="24.61" lon="121.48"><ele>1050</ele><time>2027-01-02T04:50:10Z</time></trkpt>
 * Times are UTC; we keep epoch ms and show them in the viewer's local time.
 *
 * A track: { name, pts: [{lat, lon, ele, t (ms), km (cumulative)}] }
 * Pure functions only — no DOM, no storage.
 */
import { POIS } from '../core/data.js';
import { inVar, kmOf } from '../core/state.js';
import { clockAt, stayOf } from './time.js';
import { distKm, nearestOnRoute } from './photoPlace.js';

const MIN_STEP_KM = 0.015; // thin the track: keep a point every 15 m …
const MAX_GAP_MS = 30000; // … or every 30 s (so stops keep their duration)
const MOVING_KMH = 3; // slower than this counts as stopped
const VISIT_KM = 0.4; // "at the stop" radius, widened by how far the stop is from the road (p.off, m)
const PHOTO_MATCH_MS = 10 * 60000; // photo time must be within 10 min of a track point

/** Minutes after local midnight for an epoch ms. */
export const todOf = (ms) => {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
};

/**
 * Parse GPX text. Uses regular expressions rather than DOMParser so this stays a pure module;
 * GPX is simple and machine-written, which makes that safe enough.
 * @returns {{name:string, pts:Array}}  throws Error('no points') if nothing usable was found
 */
export function parseGpx(text) {
  const name = (/<name>([^<]{1,120})<\/name>/.exec(text) || [])[1]?.trim() || '';
  const raw = [];
  const re = /<(trkpt|rtept)\b([^>]*)>([\s\S]*?)<\/\1>|<(trkpt|rtept)\b([^>]*)\/>/g;
  for (let m; (m = re.exec(text)); ) {
    const attrs = m[2] ?? m[5];
    const body = m[3] ?? '';
    const lat = +(/lat="([-\d.]+)"/.exec(attrs) || [])[1];
    const lon = +(/lon="([-\d.]+)"/.exec(attrs) || [])[1];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const ele = +(/<ele>([-\d.]+)<\/ele>/.exec(body) || [])[1];
    const t = Date.parse((/<time>([^<]+)<\/time>/.exec(body) || [])[1] || '');
    raw.push({ lat, lon, ele: Number.isFinite(ele) ? ele : null, t: Number.isFinite(t) ? t : null });
  }
  if (raw.length < 2) throw new Error('no points');

  // thin out and accumulate distance
  const pts = [];
  let km = 0;
  raw.forEach((p, i) => {
    const last = pts[pts.length - 1];
    if (last) {
      const d = distKm(last, p);
      const isFinal = i === raw.length - 1; // always keep the end point
      if (!isFinal && d < MIN_STEP_KM && !(p.t && last.t && p.t - last.t >= MAX_GAP_MS)) return;
      km += d;
    }
    pts.push({ ...p, km: Math.round(km * 1000) / 1000 });
  });
  return { name, pts };
}

/** Totals: distance, start/end (ms), moving minutes, climb. */
export function summarize(track) {
  const P = track.pts;
  let moving = 0;
  let up = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1];
    const b = P[i];
    if (a.t && b.t && b.t > a.t) {
      const h = (b.t - a.t) / 3600000;
      if ((b.km - a.km) / h > MOVING_KMH) moving += h * 60;
    }
    if (a.ele != null && b.ele != null && b.ele > a.ele) up += b.ele - a.ele;
  }
  return { km: P[P.length - 1].km, start: P[0].t, end: P[P.length - 1].t, moving, up, timed: !!(P[0].t && P[P.length - 1].t) };
}

/**
 * For each planned stop (waypoints and stops with a planned stay), find when the track actually
 * arrived and left. Stops are matched in route order, each search starting where the previous one
 * ended — so the start (台北) and the finish (台北車站) don't grab each other's visits.
 * @returns {Array<{p, plan:number, planStay:number, arrive:number|null, leave:number|null}>}  times in local minutes
 */
export function compareWithPlan(track) {
  const P = track.pts;
  const stops = POIS.filter((p) => inVar(p) && (p.cat === 'wp' || stayOf(p) > 0)).sort((a, b) => kmOf(a) - kmOf(b));
  let from = 0;
  return stops.map((p, idx) => {
    const row = { p, plan: clockAt(kmOf(p)), planStay: stayOf(p), arrive: null, leave: null };
    // the finish only counts near the end of the ride; the start only near the beginning
    const lo = idx === stops.length - 1 ? Math.max(from, Math.floor(P.length * 0.5)) : from;
    const R = VISIT_KM + (p.off || 0) / 1000;
    let i = lo;
    while (i < P.length && distKm(P[i], p) > R) i++;
    if (i >= P.length || !P[i].t) return row;
    // the visit lasts until the rider has ridden 1 km without coming back inside the radius
    // (GPS jitter or a short walk around the stop shouldn't split one visit into several)
    let j = i;
    for (let k = i + 1; k < P.length && P[k].km - P[j].km <= 1; k++) if (distKm(P[k], p) <= R) j = k;
    row.arrive = todOf(P[i].t);
    row.leave = todOf(P[j].t);
    // next stop searches from this ARRIVAL, so stops in the same town (礁溪溫泉 / 礁溪晚餐) share one visit
    from = i;
    return row;
  });
}

/**
 * Where was the rider at a photo's capture time? ("YYYY-MM-DDTHH:MM:SS", camera local time)
 * @returns {{lat, lon}|null}
 */
export function positionAt(track, iso) {
  const t = Date.parse(iso || ''); // no zone suffix → parsed as local time, same as the camera
  if (!track || !Number.isFinite(t)) return null;
  let best = null;
  for (const p of track.pts) {
    if (!p.t) continue;
    const d = Math.abs(p.t - t);
    if (!best || d < best.d) best = { d, p };
  }
  return best && best.d <= PHOTO_MATCH_MS ? { lat: best.p.lat, lon: best.p.lon } : null;
}

/** How far the track strays from the planned route (km) — used to warn about a wrong file. */
export function offRouteShare(track) {
  const sample = track.pts.filter((_, i) => i % Math.max(1, Math.floor(track.pts.length / 200)) === 0);
  return sample.filter((p) => nearestOnRoute(p).d > 3).length / sample.length;
}
