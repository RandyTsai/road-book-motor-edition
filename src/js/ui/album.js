/**
 * 旅程相簿 — side panel listing every photo, grouped by stop in route order (起點 → A → B → …).
 *
 *  - Toolbar: 整批上傳 (multi-file picker; photos auto-place via EXIF), where photos are stored.
 *  - Viewer: the selected photo large, with capture time, how it was placed, a "move to stop"
 *    select and a two-step delete.
 *  - Groups: waypoints A–E are always shown as the timeline skeleton; other stops appear when
 *    they have photos or saved links. Each group shows thumbnails, times and the rider's links.
 *  - Clicking a photo flies the 3D map to where it was taken (GPS) or to its stop.
 *
 * Other modules open it at a photo by dispatching `document` event "photo:open" { detail: id }.
 */
import { POIS } from '../core/data.js';
import { inVar, kmOf } from '../core/state.js';
import { $, esc, toast } from '../core/dom.js';
import { CAT_COLOR } from '../core/categories.js';
import { clockAt, fmt } from '../model/time.js';
import { flyTo } from '../scene/camera.js';
import { allPhotos, addPhotos, movePhoto, removePhoto, photosMode, onPhotosChange, cloudUsage } from '../services/photos.js';
import { notesFor } from '../services/notes.js';
import { linkList } from './popup.js';

const panel = $('alb');
const btn = $('albbtn');
const body = $('albc');
const viewer = $('albview');
let selected = null; // id of the photo shown in the viewer
let armed = null; // two-step delete state

const HOW = {
  gps: '📍 依照片 GPS 歸位',
  track: '🛰 依拍攝時間對實際軌跡',
  time: '🕒 依拍攝時間對時間表推算',
  manual: '✋ 手動指定',
  none: '未歸位',
};

/** "2027-01-02T12:31:05" → "1/2 12:31" */
const showTime = (iso) => {
  const m = /^\d{4}-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(iso || '');
  return m ? `${+m[1]}/${+m[2]} ${m[3]}:${m[4]}` : '時間不明';
};

/* ------------------------------------------------------------------ open / close */

export function openAlbum(photoId) {
  $('rem').classList.remove('open'); // the two panels share the same spot
  $('rembtn').setAttribute('aria-expanded', false);
  panel.classList.add('open');
  btn.setAttribute('aria-expanded', true);
  if (photoId) select(photoId, false);
  render();
}
function closeAlbum() {
  panel.classList.remove('open');
  btn.setAttribute('aria-expanded', false);
}
btn.addEventListener('click', () => (panel.classList.contains('open') ? closeAlbum() : openAlbum()));
$('albx').addEventListener('click', closeAlbum);
$('rembtn').addEventListener('click', closeAlbum);
document.addEventListener('photo:open', (e) => openAlbum(e.detail));

/* ------------------------------------------------------------------ upload */

/**
 * Shared by the album toolbar and the stop cards: process files, show progress, summarize.
 * @param {FileList} files
 * @param {string} [poi] force all photos onto this stop
 */
export async function uploadPhotos(files, poi) {
  if (!files?.length) return;
  const prog = $('albprog');
  const r = await addPhotos(files, {
    poi,
    onProgress: (d, n) => {
      prog.hidden = d >= n;
      prog.textContent = `處理中 ${d} / ${n} 張…（壓縮後${photosMode() === 'cloud' ? '上傳到路書' : '存在這台裝置'}）`;
    },
  });
  const parts = [`已加入 ${r.added} 張`];
  if (r.gps) parts.push(`${r.gps} 張依 GPS`);
  if (r.track) parts.push(`${r.track} 張依實際軌跡`);
  if (r.time) parts.push(`${r.time} 張依時間`);
  if (r.manual) parts.push(`${r.manual} 張指定到這個點`);
  if (r.none) parts.push(`${r.none} 張未歸位（請在相簿手動指定）`);
  if (r.skipped) parts.push(`${r.skipped} 張已上傳過、略過`);
  if (r.failed.length) parts.push(`${r.failed.length} 張無法讀取（HEIC 請改用 JPEG）：${r.failed.slice(0, 3).join('、')}`);
  toast(parts.join('，') + '。');
  render();
}
$('albfile').addEventListener('change', (e) => {
  uploadPhotos(e.target.files);
  e.target.value = ''; // allow picking the same files again
});

/* ------------------------------------------------------------------ render */

function thumbHTML(p) {
  return `<button type="button" class="th${p.id === selected ? ' sel' : ''}" data-ph="${esc(p.id)}" title="${esc(HOW[p.how] || '')}">
    <img src="${esc(p.thumbSrc)}" alt="${esc(p.name || '照片')}" loading="lazy" /><span>${esc(showTime(p.time).split(' ')[1] || '')}</span></button>`;
}

function groupHTML(p, photos) {
  const notes = notesFor(p.name);
  const head = p.cat === 'wp' ? `<i class="wpdot">${esc(p.letter)}</i>` : `<i class="dot" style="--c:${CAT_COLOR[p.cat]}"></i>`;
  return `<div class="ag${photos.length || notes.length ? '' : ' empty'}">
    <div class="agh">${head}<b>${esc(p.short || p.name)}</b>
      <small>${kmOf(p).toFixed(0)} km・預計 ${fmt(clockAt(kmOf(p)))}${photos.length ? '・' + photos.length + ' 張' : ''}</small></div>
    ${photos.length ? `<div class="agg">${photos.map(thumbHTML).join('')}</div>` : ''}
    ${notes.length ? linkList(notes) : ''}
  </div>`;
}

function render() {
  $('albn').textContent = allPhotos().length || ''; // count on the toolbar button, even while closed
  if (!panel.classList.contains('open')) return;
  const photos = allPhotos();
  const stops = POIS.filter(inVar);
  const byPoi = new Map();
  const unplaced = [];
  for (const ph of photos) {
    if (ph.poi && stops.some((s) => s.name === ph.poi)) {
      if (!byPoi.has(ph.poi)) byPoi.set(ph.poi, []);
      byPoi.get(ph.poi).push(ph);
    } else unplaced.push(ph); // no stop, or a stop of the other return route
  }

  const mode = photosMode();
  $('albmode').textContent =
    mode === 'cloud'
      ? '照片壓縮到 1600px 後存在這個路書的檔案空間，分享對象都看得到、換裝置也在。'
      : window.claude
        ? '你沒有這個路書的編輯權限，新照片只會存在這台裝置的瀏覽器。'
        : '照片壓縮到 1600px 後存在這台裝置的瀏覽器（IndexedDB），不會上傳；清除網站資料會一起刪除。';
  $('albsum').textContent = photos.length ? `共 ${photos.length} 張・${byPoi.size} 個停靠點` : '';
  if (mode === 'cloud')
    cloudUsage().then((u) => {
      if (u) $('albmode').textContent += ` 已用 ${(u.bytes / 1048576).toFixed(0)} / ${(u.maxBytes / 1048576).toFixed(0)} MB。`;
    });

  // timeline: always the waypoints, plus any stop with photos or links
  const shown = stops.filter((p) => p.cat === 'wp' || byPoi.has(p.name) || notesFor(p.name).length).sort((a, b) => kmOf(a) - kmOf(b));
  body.innerHTML =
    (unplaced.length
      ? `<div class="ag unplaced"><div class="agh"><i class="dot" style="--c:#999"></i><b>未歸位</b>
           <small>${unplaced.length} 張・沒有 GPS／時間，或離路線太遠：點照片再選停靠點</small></div>
           <div class="agg">${unplaced.map(thumbHTML).join('')}</div></div>`
      : '') +
    shown.map((p) => groupHTML(p, byPoi.get(p.name) || [])).join('') +
    (photos.length
      ? ''
      : `<p class="albempty">還沒有照片。按上面的「整批上傳」一次選好整趟的照片，系統會依 GPS 或拍攝時間自動分到各停靠點。</p>`);
  renderViewer();
}

function renderViewer() {
  const p = allPhotos().find((x) => x.id === selected);
  if (!p) {
    viewer.hidden = true;
    return;
  }
  viewer.hidden = false;
  const opts = POIS.filter(inVar)
    .sort((a, b) => kmOf(a) - kmOf(b))
    .map(
      (s) =>
        `<option value="${esc(s.name)}"${s.name === p.poi ? ' selected' : ''}>${esc((s.letter ? s.letter + ' ' : '') + s.name)}</option>`,
    )
    .join('');
  viewer.innerHTML = `<img src="${esc(p.src)}" alt="${esc(p.name || '照片')}" />
    <div class="vmeta"><b>${esc(showTime(p.time))}</b>・${esc(HOW[p.how] || '')}${p.local ? '・存在這台裝置' : ''}</div>
    ${
      p.editable
        ? `<div class="vact"><label>放到<select id="albmove"><option value="">（未歸位）</option>${opts}</select></label>
           <button type="button" id="albdel" class="rm">刪除</button></div>`
        : ''
    }`;
}

/** Show a photo in the viewer and fly the map to where it was taken. */
function select(id, fly = true) {
  selected = id;
  const p = allPhotos().find((x) => x.id === id);
  if (!p) return;
  const stop = POIS.find((s) => s.name === p.poi);
  const at = p.lat != null && (p.how === 'gps' || p.how === 'track') ? p : stop || (p.lat != null ? p : null);
  if (fly && at) flyTo(at);
}

/* ------------------------------------------------------------------ events */

body.addEventListener('click', (e) => {
  const th = e.target.closest('button.th');
  if (!th) return;
  select(th.dataset.ph);
  render();
  viewer.scrollIntoView({ block: 'nearest' });
});

viewer.addEventListener('change', async (e) => {
  if (e.target.id !== 'albmove') return;
  const p = allPhotos().find((x) => x.id === selected);
  if (!p) return;
  try {
    await movePhoto(p, e.target.value);
    toast(e.target.value ? `已移到「${e.target.value}」。` : '已改為未歸位。');
  } catch (err) {
    toast('移動失敗：' + (err?.message || '請稍後再試'));
  }
  render();
});

// Two-step delete (the artifact sandbox blocks confirm()).
viewer.addEventListener('click', async (e) => {
  if (e.target.id !== 'albdel') return;
  const p = allPhotos().find((x) => x.id === selected);
  if (!p) return;
  if (armed !== p.id) {
    armed = p.id;
    e.target.classList.add('armed');
    e.target.textContent = '確定刪除？';
    setTimeout(() => {
      if (armed === p.id && e.target.isConnected) {
        armed = null;
        e.target.classList.remove('armed');
        e.target.textContent = '刪除';
      }
    }, 5000);
    return;
  }
  armed = null;
  try {
    await removePhoto(p);
    selected = null;
    toast('照片已刪除。');
  } catch (err) {
    toast('刪除失敗：' + (err?.message || '請稍後再試'));
  }
  render();
});

onPhotosChange(render);
