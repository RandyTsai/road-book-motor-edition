/**
 * "我的照片" — the rider's own trip photos, attached to stops.
 *
 * Pipeline for every uploaded file (addPhotos):
 *   1. read EXIF (GPS + capture time) from the ORIGINAL bytes      → model/exif.js
 *   2. decode + shrink in the browser: 1600 px long edge (JPEG q.85) and a 360 px thumbnail
 *   3. auto-place on a stop (GPS → capture time → unplaced)          → model/photoPlace.js
 *   4. store
 *
 * Storage backends
 *  - cloud: claude.ai artifact. Image files go to the artifact's file space (`assets` capability,
 *           only people who can EDIT the artifact may upload); one document per photo in the
 *           `db` collection "photos" holds the asset ids + placement. Everyone the artifact is
 *           shared with sees the photos, synced live.
 *  - local: IndexedDB in this browser (standalone HTML / GitHub Pages, or a viewer without edit
 *           rights). Holds the shrunk JPEG blobs, so it survives reloads but not "clear site data",
 *           and it never leaves this device.
 *
 * A photo: { id, poi (stop name|null), how ('gps'|'track'|'time'|'manual'|'none'), lat, lon, km,
 *            time (capture "YYYY-MM-DDTHH:MM:SS"|null), w, h, ts (added, ms), name, sig,
 *            a / th (asset ids, cloud) | full / thumb (Blobs, local),
 *            src / thumbSrc (display URLs, derived), local (bool), editable (bool) }
 */
import { readExif } from '../model/exif.js';
import { placePhoto } from '../model/photoPlace.js';
import { activeTrack } from './tracks.js';
import { toast } from '../core/dom.js';
import { idb } from '../core/idb.js';

const FULL_PX = 1600;
const THUMB_PX = 360;
const COLLECTION = 'photos';

let db = null; // db namespace (read: everyone; write: per artifact rules)
let assets = null; // assets namespace (only editors get one)
let cloud = null; // Map id → photo from the db snapshot
let local = []; // photos from IndexedDB
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

/** Register a callback for any change (initial load included). */
export const onPhotosChange = (fn) => listeners.add(fn);

/** Where NEW photos go: 'cloud' when this viewer may upload to the artifact, else 'local'. */
export const photosMode = () => (db && assets ? 'cloud' : 'local');

/** All photos, in capture order. */
export function allPhotos() {
  return [...(cloud ? cloud.values() : []), ...local].sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.ts - b.ts);
}
export const photosFor = (poi) => allPhotos().filter((p) => p.poi === poi);

/** Number of photos per stop name (pin badges). */
export function photoCounts() {
  const m = new Map();
  for (const p of allPhotos()) if (p.poi) m.set(p.poi, (m.get(p.poi) || 0) + 1);
  return m;
}

/* ------------------------------------------------------------------ local backend helpers */

/** Give a stored local record its display URLs. */
function hydrateLocal(rec) {
  return { ...rec, local: true, editable: true, src: URL.createObjectURL(rec.full), thumbSrc: URL.createObjectURL(rec.thumb) };
}

/* ------------------------------------------------------------------ init */

/** Load local photos and, inside claude.ai, connect to the artifact's db + file space. */
export async function initPhotos() {
  try {
    const recs = await idb.all('photos');
    local = recs.map(hydrateLocal);
    emit();
  } catch (e) {
    /* IndexedDB unavailable (private mode / sandbox) — local photos disabled */
  }
  const use = window.claude?.use;
  if (!use) return;
  try {
    const [d, a] = await Promise.all([use('db').catch(() => null), use('assets').catch(() => null)]);
    assets = a;
    if (!d) return emit();
    db = d;
    const timer = setTimeout(() => !cloud && toast('雲端相簿還連不上，先顯示這台裝置上的照片。'), 10000);
    db.collection(COLLECTION).onSnapshot(
      (snap) => {
        clearTimeout(timer);
        cloud = new Map(
          snap.docs.map((doc) => {
            const p = doc.data();
            return [
              doc.id,
              { ...p, id: doc.id, local: false, editable: !!assets, src: '/_blob/' + p.a, thumbSrc: '/_blob/' + (p.th || p.a) },
            ];
          }),
        );
        emit();
      },
      () => {
        clearTimeout(timer);
        cloud = null;
        emit();
      },
    );
  } catch (e) {
    /* not inside claude.ai */
  }
}

/* ------------------------------------------------------------------ image processing */

/** Decode a File (EXIF orientation applied) — rejects for formats the browser can't read (e.g. HEIC on Chrome). */
async function decode(file) {
  if ('createImageBitmap' in window) return createImageBitmap(file, { imageOrientation: 'from-image' });
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Shrink to `max` px on the long edge and encode as JPEG. */
function shrink(img, max, q) {
  const w0 = img.width;
  const h0 = img.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res({ blob: b, w: c.width, h: c.height }) : rej(new Error('encode'))), 'image/jpeg', q),
  );
}

const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/** File fingerprint, so uploading the same batch twice doesn't duplicate photos. */
const sigOf = (f) => `${f.name}|${f.size}|${f.lastModified}`;

/* ------------------------------------------------------------------ add / edit / remove */

/**
 * Process and store files.
 * @param {File[]} files
 * @param {{poi?:string, onProgress?:(done:number,total:number)=>void}} opt  poi = force this stop (upload from a stop card)
 * @returns {Promise<{added:number, gps:number, time:number, manual:number, none:number, skipped:number, failed:string[]}>}
 */
export async function addPhotos(files, { poi, onProgress } = {}) {
  const r = { added: 0, gps: 0, track: 0, time: 0, manual: 0, none: 0, skipped: 0, failed: [] };
  const seen = new Set(allPhotos().map((p) => p.sig));
  const list = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
  let done = 0;
  onProgress?.(0, list.length);

  // two at a time: decoding a 12-MP photo is heavy on phones
  const queue = [...list];
  const worker = async () => {
    for (let f; (f = queue.shift()); ) {
      try {
        if (seen.has(sigOf(f))) r.skipped++;
        else {
          seen.add(sigOf(f));
          const how = await addOne(f, poi);
          r.added++;
          r[how]++;
        }
      } catch (e) {
        r.failed.push(f.name + (e?.code ? `（${e.code}）` : ''));
      }
      onProgress?.(++done, list.length);
    }
  };
  await Promise.all([worker(), worker()]);
  return r;
}

async function addOne(file, forcedPoi) {
  const exif = readExif(await file.arrayBuffer());
  const img = await decode(file);
  const full = await shrink(img, FULL_PX, 0.85);
  const thumb = await shrink(img, THUMB_PX, 0.78);
  img.close?.();

  const placed = placePhoto(exif, activeTrack());
  let how = placed.how;
  let poi = placed.poi;
  if (forcedPoi) {
    poi = forcedPoi;
    if (how !== 'gps') how = 'manual';
  }
  if (!poi && how !== 'none') how = 'none';
  const meta = {
    poi,
    how,
    lat: placed.lat,
    lon: placed.lon,
    km: placed.km,
    time: exif.time || null,
    w: full.w,
    h: full.h,
    ts: Date.now(),
    name: file.name.slice(0, 120),
    sig: sigOf(file),
  };

  if (photosMode() === 'cloud') {
    const upFull = await withRetry(() => assets.upload(full.blob, { type: 'image/jpeg' }));
    const upThumb = await withRetry(() => assets.upload(thumb.blob, { type: 'image/jpeg' }));
    await db.doc(`${COLLECTION}/${newId()}`).set({ ...meta, a: upFull.id, th: upThumb.id });
  } else {
    const rec = { ...meta, id: newId(), full: full.blob, thumb: thumb.blob };
    await idb.put('photos', rec);
    local.push(hydrateLocal(rec));
    emit();
  }
  return how;
}

/** `store_unavailable` is the one transient asset error worth a single retry. */
async function withRetry(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e?.code !== 'store_unavailable') throw e;
    await new Promise((r) => setTimeout(r, 1500));
    return fn();
  }
}

/** Save changed placement fields of one photo. */
async function patchPhoto(photo, patch) {
  if (photo.local) {
    const rec = await idb.get('photos', photo.id);
    await idb.put('photos', { ...rec, ...patch });
    Object.assign(photo, patch);
    const i = local.findIndex((p) => p.id === photo.id);
    if (i >= 0) Object.assign(local[i], patch);
    emit();
  } else {
    await db.doc(`${COLLECTION}/${photo.id}`).update(patch);
  }
}

/** Move a photo to another stop (or null = unplaced). */
export function movePhoto(photo, poi) {
  return patchPhoto(photo, { poi: poi || null, how: poi ? 'manual' : 'none' });
}

/**
 * After a ride track is imported: re-place every photo that was placed by the planned
 * timetable or couldn't be placed, using the real track. GPS and hand-placed photos are kept.
 * @returns {Promise<number>} how many photos moved
 */
export async function replaceWithTrack(track) {
  let n = 0;
  for (const ph of allPhotos()) {
    if (!['time', 'none', 'track'].includes(ph.how) || !ph.time || (!ph.local && !ph.editable)) continue;
    const r = placePhoto({ time: ph.time }, track);
    if (r.how !== 'track' || (r.poi === ph.poi && ph.how === 'track')) continue;
    await patchPhoto(ph, { poi: r.poi, how: r.poi ? 'track' : 'none', lat: r.lat, lon: r.lon, km: r.km });
    n++;
  }
  return n;
}

/** Delete a photo for good (its document and both image files). */
export async function removePhoto(photo) {
  if (photo.local) {
    await idb.del('photos', photo.id);
    URL.revokeObjectURL(photo.src);
    URL.revokeObjectURL(photo.thumbSrc);
    local = local.filter((p) => p.id !== photo.id);
    emit();
    return;
  }
  // document first: if a file delete then fails, nothing points at it any more
  await db.doc(`${COLLECTION}/${photo.id}`).delete();
  for (const id of [photo.a, photo.th]) if (id) await assets.delete(id).catch(() => {});
}

/** Storage meter for the cloud file space, or null outside claude.ai / for non-editors. */
export async function cloudUsage() {
  try {
    return assets ? (await assets.list()).usage : null;
  } catch (e) {
    return null;
  }
}
