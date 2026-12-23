/**
 * 騎乘紀錄 — imported GPX ride tracks.
 *
 * Storage backends (same rules as photos, see services/photos.js):
 *  - cloud: the thinned track is saved as a JSON file in the artifact's file space (`assets`,
 *           editors only) and one document per track in the `db` collection "tracks"
 *           { name, a (asset id), ts, km, start, end, n }. Everyone the artifact is shared with
 *           sees it.
 *  - local: IndexedDB store "tracks" on this browser.
 * The original GPX is never uploaded — only the parsed, thinned points.
 *
 * Several tracks can be kept; one is "active" (shown on the map and compared with the plan).
 * The active choice is remembered per browser; by default the newest track.
 */
import { parseGpx, offRouteShare } from '../model/track.js';
import { idb } from '../core/idb.js';
import { store } from '../core/store.js';
import { toast } from '../core/dom.js';

const COLLECTION = 'tracks';
let db = null;
let assets = null;
let cloudMeta = null; // Map id → doc data
let local = []; // [{id, name, ts, ..., pts}]
const loaded = new Map(); // id → track {name, pts} (cloud tracks are fetched lazily)
let activeId = store.get('track', null);
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

export const onTracksChange = (fn) => listeners.add(fn);
export const tracksMode = () => (db && assets ? 'cloud' : 'local');

/** Metadata of every stored track, newest first. */
export function allTracks() {
  const cloud = cloudMeta ? [...cloudMeta.entries()].map(([id, m]) => ({ ...m, id, local: false, editable: !!assets })) : [];
  return [...cloud, ...local.map((t) => ({ ...t, local: true, editable: true }))].sort((a, b) => b.ts - a.ts);
}

/** The active track's metadata (or null). */
export function activeMeta() {
  const all = allTracks();
  return all.find((t) => t.id === activeId) || all[0] || null;
}

/** The active track with points, or null if none / not loaded yet (a change event follows the load). */
export function activeTrack() {
  const m = activeMeta();
  if (!m) return null;
  if (loaded.has(m.id)) return loaded.get(m.id);
  if (!m.local) loadCloud(m);
  return null;
}

export function setActive(id) {
  activeId = id;
  store.set('track', id);
  emit();
}

/* ------------------------------------------------------------------ compact storage format */

// points are stored as [lat, lon, ele, t, km] rows — about half the size of objects
const pack = (pts) => pts.map((p) => [+p.lat.toFixed(6), +p.lon.toFixed(6), p.ele == null ? null : Math.round(p.ele), p.t, p.km]);
const unpack = (rows) => rows.map(([lat, lon, ele, t, km]) => ({ lat, lon, ele, t, km }));

async function loadCloud(m) {
  if (loaded.has(m.id) || m.loading) return;
  m.loading = true;
  try {
    const res = await fetch('/_blob/' + m.a);
    const j = await res.json();
    loaded.set(m.id, { name: m.name, pts: unpack(j.pts) });
    emit();
  } catch (e) {
    toast('雲端軌跡讀取失敗，請重新整理再試。');
  }
}

/* ------------------------------------------------------------------ init */

export async function initTracks() {
  try {
    local = (await idb.all('tracks')).map((r) => {
      loaded.set(r.id, { name: r.name, pts: unpack(r.pts) });
      const { pts, ...meta } = r;
      return meta;
    });
    emit();
  } catch (e) {
    /* IndexedDB unavailable */
  }
  const use = window.claude?.use;
  if (!use) return;
  try {
    const [d, a] = await Promise.all([use('db').catch(() => null), use('assets').catch(() => null)]);
    assets = a;
    if (!d) return emit();
    db = d;
    db.collection(COLLECTION).onSnapshot(
      (snap) => {
        cloudMeta = new Map(snap.docs.map((doc) => [doc.id, doc.data()]));
        emit();
      },
      () => {
        cloudMeta = null;
        emit();
      },
    );
  } catch (e) {
    /* not inside claude.ai */
  }
}

/* ------------------------------------------------------------------ import / delete */

/**
 * Parse a GPX file and store it as the active track.
 * @returns {Promise<{track, offRoute:number}>}  offRoute = share of points > 3 km from the planned route
 */
export async function importGpx(file) {
  const text = await file.text();
  const track = parseGpx(text);
  if (!track.name) track.name = file.name.replace(/\.gpx$/i, '');
  const P = track.pts;
  const meta = {
    name: track.name.slice(0, 80),
    ts: Date.now(),
    km: P[P.length - 1].km,
    start: P[0].t,
    end: P[P.length - 1].t,
    n: P.length,
  };
  const id = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (tracksMode() === 'cloud') {
    const blob = new Blob([JSON.stringify({ v: 1, pts: pack(P) })], { type: 'application/json' });
    const up = await assets.upload(blob, { type: 'application/json' });
    loaded.set(id, track);
    await db.doc(`${COLLECTION}/${id}`).set({ ...meta, a: up.id });
  } else {
    await idb.put('tracks', { id, ...meta, pts: pack(P) });
    local.push({ id, ...meta });
    loaded.set(id, track);
  }
  setActive(id);
  return { track, offRoute: offRouteShare(track) };
}

/** Delete a track for good. */
export async function removeTrack(meta) {
  if (meta.local) {
    await idb.del('tracks', meta.id);
    local = local.filter((t) => t.id !== meta.id);
  } else {
    await db.doc(`${COLLECTION}/${meta.id}`).delete();
    if (meta.a) await assets.delete(meta.a).catch(() => {});
  }
  loaded.delete(meta.id);
  if (activeId === meta.id) activeId = null;
  emit();
}
