/**
 * "我的連結" — URLs the rider saves on a stop (Threads / IG / FB posts, news, anything https).
 *
 * Storage backends
 *  - cloud: the artifact's `db` capability (collection "notes", one document per link).
 *           Synced live across devices and visible to people the artifact is shared with.
 *           Only available when the page runs as a claude.ai artifact that declares `db`.
 *  - local: localStorage on this browser (standalone HTML, GitHub Pages, or when the viewer can't write).
 * Both can be exported/imported as JSON, so notes can be moved between devices or committed
 * to the repo (data/user_links.json is merged into the built page by scripts/build_data.py).
 *
 * A note: { id, poi (POI name), u (url), t (title), s (source key), ts (ms), local? }
 */
import { store } from '../core/store.js';
import { isSafeUrl, toast } from '../core/dom.js';

const LOCAL_KEY = 'notes';
let local = store.get(LOCAL_KEY, []); // array of notes
let cloud = null; // Map id → note, when db is live
let db = null;
let readOnly = false;
const listeners = new Set();
const emit = () => listeners.forEach((f) => f());

/** Register a callback for any change (initial load included). */
export function onNotesChange(fn) {
  listeners.add(fn);
}

/** 'cloud' | 'local' – shown in the UI so the rider knows where notes live. */
export const notesMode = () => (db && !readOnly ? 'cloud' : 'local');

/** Try to connect to the artifact database. Silently stays local outside claude.ai. */
export function initNotes() {
  try {
    const p = window.claude?.use?.('db');
    if (!p) return;
    p.then((d) => {
      if (!d) return;
      db = d;
      const timer = setTimeout(() => {
        if (!cloud) toast('雲端筆記還連不上，先顯示這台裝置上的筆記。');
      }, 10000);
      db.collection('notes').onSnapshot(
        (snap) => {
          clearTimeout(timer);
          cloud = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
          emit();
        },
        () => {
          clearTimeout(timer);
          db = null;
          cloud = null;
          emit();
        },
      );
    }).catch(() => {});
  } catch (e) {
    /* not inside claude.ai */
  }
}

/** Guess the source from the hostname. */
export function sourceOf(url) {
  let h = '';
  try {
    h = new URL(url).hostname.replace(/^www\./, '');
  } catch (e) {
    return 'web';
  }
  if (/threads\.(net|com)$/.test(h)) return 'threads';
  if (/instagram\.com$/.test(h)) return 'ig';
  if (/(facebook\.com|fb\.watch|fb\.com)$/.test(h)) return 'fb';
  if (/(youtube\.com|youtu\.be)$/.test(h)) return 'yt';
  if (/(google\.[a-z.]+|goo\.gl)$/.test(h) && /maps|goo\.gl/.test(url)) return 'maps';
  if (/ptt\.cc$/.test(h)) return 'ptt';
  if (/dcard\.tw$/.test(h)) return 'dcard';
  if (/(cna\.com\.tw|ltn\.com\.tw|udn\.com|chinatimes\.com|ettoday\.net|tvbs\.com\.tw|setn\.com|thb\.gov\.tw)$/.test(h)) return 'news';
  return 'web';
}

const DEFAULT_TITLE = {
  threads: 'Threads 貼文',
  ig: 'Instagram 貼文',
  fb: 'Facebook 貼文',
  yt: 'YouTube 影片',
  maps: 'Google 地圖',
  news: '新聞報導',
  ptt: 'PTT 文章',
  dcard: 'Dcard 文章',
};

/** All notes for a POI, newest first. */
export function notesFor(poi) {
  const list = [...(cloud ? [...cloud.values()] : []), ...local.map((n) => ({ ...n, local: true }))];
  return list.filter((n) => n.poi === poi && isSafeUrl(n.u)).sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

/** Number of notes per POI name (for badges). */
export function noteCounts() {
  const m = new Map();
  for (const n of [...(cloud ? cloud.values() : []), ...local]) if (isSafeUrl(n.u)) m.set(n.poi, (m.get(n.poi) || 0) + 1);
  return m;
}

/**
 * Save a link. Returns true on success.
 * @param {string} poi POI name
 * @param {string} url must start with https://
 * @param {string} [title]
 */
export async function addNote(poi, url, title) {
  url = String(url || '').trim();
  if (!isSafeUrl(url)) {
    toast('請貼上 https:// 開頭的網址。');
    return false;
  }
  const s = sourceOf(url);
  const note = {
    poi,
    u: url,
    t:
      String(title || '')
        .trim()
        .slice(0, 120) ||
      DEFAULT_TITLE[s] ||
      new URL(url).hostname,
    s,
    ts: Date.now(),
  };
  if (db && !readOnly) {
    try {
      await db.collection('notes').add(note);
      return true;
    } catch (e) {
      if (e && e.code === 'invalid_argument') readOnly = true; // viewer can't write shared data
      toast('沒辦法存到雲端，先存在這台裝置。');
    }
  }
  local = [...local, { ...note, id: 'l' + note.ts.toString(36) + Math.random().toString(36).slice(2, 6) }];
  store.set(LOCAL_KEY, local);
  emit();
  return true;
}

export async function removeNote(note) {
  if (!note.local && db) {
    try {
      await db.doc('notes/' + note.id).delete();
      return;
    } catch (e) {
      toast('刪除失敗：' + (e?.message || '請稍後再試'));
      return;
    }
  }
  local = local.filter((n) => n.id !== note.id);
  store.set(LOCAL_KEY, local);
  emit();
}

/** Upload this browser's local notes to the cloud (explicit user action). */
export async function syncLocalToCloud() {
  if (!db || readOnly || !local.length) return 0;
  let n = 0;
  for (const note of local) {
    try {
      const { id, local: _l, ...body } = note;
      await db.collection('notes').add(body);
      n++;
    } catch (e) {
      break;
    }
  }
  if (n === local.length) {
    local = [];
    store.set(LOCAL_KEY, local);
  }
  emit();
  return n;
}

export const localCount = () => local.length;

/** JSON backup of every note visible here. */
export function exportNotes() {
  const all = [...(cloud ? cloud.values() : []), ...local].map(({ poi, u, t, s, ts }) => ({ poi, u, t, s, ts }));
  return JSON.stringify({ app: 'moto0102-roadbook', version: 1, notes: all }, null, 2);
}

/** Import a backup (adds to the current backend, skipping duplicates). */
export async function importNotes(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    toast('檔案不是有效的 JSON。');
    return 0;
  }
  const have = new Set([...(cloud ? cloud.values() : []), ...local].map((n) => n.poi + '|' + n.u));
  let n = 0;
  for (const it of data.notes || []) {
    if (!it || !it.poi || have.has(it.poi + '|' + it.u)) continue;
    if (await addNote(it.poi, it.u, it.t)) n++;
  }
  return n;
}
