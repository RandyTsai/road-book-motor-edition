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

const POINT_RE = /<(trkpt|rtept)\b([^>]*)>([\s\S]*?)<\/\1>|<(trkpt|rtept)\b([^>]*)\/>/g;
const num = (re, s) => +(re.exec(s) || [])[1];

/** One <trkpt>/<rtept> match → {lat, lon, ele|null, t|null}, or null when the position is unusable. */
function pointOf(attrs, body) {
  const lat = num(/lat="([-\d.]+)"/, attrs);
  const lon = num(/lon="([-\d.]+)"/, attrs);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const ele = num(/<ele>([-\d.]+)<\/ele>/, body);
  const t = Date.parse((/<time>([^<]+)<\/time>/.exec(body) || [])[1] || '');
  return { lat, lon, ele: Number.isFinite(ele) ? ele : null, t: Number.isFinite(t) ? t : null };
}

/** All usable points in document order. */
function rawPoints(text) {
  const raw = [];
  for (const m of text.matchAll(POINT_RE)) {
    const p = pointOf(m[2] || m[5], m[3] || ''); // attrs/body of <x ...>…</x>, or of a self-closing <x .../>
    if (p) raw.push(p);
  }
  return raw;
}

/** Keep a point if it moved 15 m, or 30 s passed (so stops keep their duration), or it is the last one. */
function keep(last, p, isFinal) {
  if (!last || isFinal) return true;
  const waited = p.t && last.t && p.t - last.t >= MAX_GAP_MS;
  return distKm(last, p) >= MIN_STEP_KM || !!waited;
}

/** Thin out points and add the cumulative distance `km`. */
function thin(raw) {
  const pts = [];
  let km = 0;
  raw.forEach((p, i) => {
    const last = pts[pts.length - 1];
    if (!keep(last, p, i === raw.length - 1)) return;
    if (last) km += distKm(last, p);
    pts.push({ ...p, km: Math.round(km * 1000) / 1000 });
  });
  return pts;
}

/**
 * Parse GPX text. Uses regular expressions rather than DOMParser so this stays a pure module;
 * GPX is simple and machine-written, which makes that safe enough.
 * @returns {{name:string, pts:Array}}  throws Error('no points') if nothing usable was found
 */
export function parseGpx(text) {
  const name = (/<name>([^<]{1,120})<\/name>/.exec(text) || [])[1]?.trim() || '';
  const raw = rawPoints(text);
  if (raw.length < 2) throw new Error('no points');
  return { name, pts: thin(raw) };
}

/**
 * Minutes spent moving faster than MOVING_KMH between two points. No extra guard is needed for
 * missing or out-of-order times: they give a negative or enormous time gap, i.e. a speed ≤ 0 or
 * close to 0, and an equal time gives 0 minutes either way.
 */
function movingMin(a, b) {
  const h = (b.t - a.t) / 3600000;
  return (b.km - a.km) / h > MOVING_KMH ? h * 60 : 0;
}
const climb = (a, b) => (a.ele != null && b.ele != null ? Math.max(0, b.ele - a.ele) : 0);

/** Totals: distance, start/end (ms), moving minutes, climb. */
export function summarize(track) {
  const P = track.pts;
  let moving = 0;
  let up = 0;
  for (let i = 1; i < P.length; i++) {
    moving += movingMin(P[i - 1], P[i]);
    up += climb(P[i - 1], P[i]);
  }
  const first = P[0];
  const last = P[P.length - 1];
  return { km: last.km, start: first.t, end: last.t, moving, up, timed: !!(first.t && last.t) };
}

/** "At the stop" radius (km): 400 m, plus how far the stop sits from the road (p.off, metres). */
export const visitRadius = (p) => VISIT_KM + (p.off || 0) / 1000;

/**
 * One visit to a stop, searching from index `lo`: the first point inside radius R, until the
 * rider has ridden 1 km without coming back inside (GPS jitter or a short walk around the stop
 * shouldn't split one visit into several). → {i, j} indexes, or null.
 */
export function findVisit(P, stop, R, lo) {
  let i = lo;
  while (i < P.length && distKm(P[i], stop) > R) i++;
  if (i >= P.length || !P[i].t) return null;
  let j = i;
  for (let k = i + 1; k < P.length && P[k].km - P[j].km <= 1; k++) if (distKm(P[k], stop) <= R) j = k;
  return { i, j };
}

/**
 * For each planned stop (waypoints and stops with a planned stay), find when the track actually
 * arrived and left. Stops are matched in route order. The next stop searches from this stop's
 * ARRIVAL, so stops in the same town (礁溪溫泉 / 礁溪晚餐) can share one visit; the finish is only
 * searched in the second half of the ride, so the start and the finish (both in Taipei) don't
 * grab each other's visits.
 * @returns {Array<{p, plan:number, planStay:number, arrive:number|null, leave:number|null}>}  times in local minutes
 */
export function compareWithPlan(track) {
  const P = track.pts;
  const stops = POIS.filter((p) => inVar(p) && (p.cat === 'wp' || stayOf(p) > 0)).sort((a, b) => kmOf(a) - kmOf(b));
  let from = 0;
  return stops.map((p, idx) => {
    const isFinish = idx === stops.length - 1;
    const lo = isFinish ? Math.max(from, Math.floor(P.length * 0.5)) : from;
    const v = findVisit(P, p, visitRadius(p), lo);
    if (v) from = v.i;
    return { p, plan: clockAt(kmOf(p)), planStay: stayOf(p), arrive: v && todOf(P[v.i].t), leave: v && todOf(P[v.j].t) };
  });
}

/** The timed point closest to epoch ms `t` → {d (ms apart), p}, or null if the track has no times. */
function closestInTime(pts, t) {
  let best = null;
  for (const p of pts) {
    if (p.t && (!best || Math.abs(p.t - t) < best.d)) best = { d: Math.abs(p.t - t), p };
  }
  return best;
}

/**
 * Where was the rider at a photo's capture time? ("YYYY-MM-DDTHH:MM:SS", camera local time)
 * @returns {{lat, lon}|null}
 */
export function positionAt(track, iso) {
  const t = Date.parse(iso || ''); // no zone suffix → parsed as local time, same as the camera
  if (!track || !Number.isFinite(t)) return null;
  const best = closestInTime(track.pts, t);
  return best && best.d <= PHOTO_MATCH_MS ? { lat: best.p.lat, lon: best.p.lon } : null;
}

/** How far the track strays from the planned route (km) — used to warn about a wrong file. */
export function offRouteShare(track) {
  const sample = track.pts.filter((_, i) => i % Math.max(1, Math.floor(track.pts.length / 200)) === 0);
  return sample.filter((p) => nearestOnRoute(p).d > 3).length / sample.length;
}
