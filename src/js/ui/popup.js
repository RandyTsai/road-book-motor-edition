/**
 * The stop card that opens when a pin (or a timetable row) is clicked:
 * description, hours, the curated links found by research, the rider's own saved links
 * ("我的連結" — add any https URL), the rider's photos of this stop ("我的照片" tab) and quick search buttons.
 */
import { $, esc, isSafeUrl, toast } from '../core/dom.js';
import { rt, kmOf } from '../core/state.js';
import { yOf, elevAt } from '../core/heights.js';
import { cv, project } from '../scene/renderer.js';
import { clockAt, fmt, status } from '../model/time.js';
import { CAT_NAME, SRC_LABEL } from '../core/categories.js';
import { notesFor, addNote, removeNote, notesMode, onNotesChange } from '../services/notes.js';
import { photosFor, photosMode, onPhotosChange } from '../services/photos.js';
import { uploadPhotos } from './album.js';

const pop = $('pop');
const body = $('popc');

/** <ul> of links with a source badge. Used for curated links, reminders and user notes. */
export function linkList(links, { removable = false } = {}) {
  if (!links || !links.length) return '';
  return `<ul class="lk">${links
    .filter((l) => isSafeUrl(l.u))
    .map(
      (l, i) =>
        `<li><a href="${esc(l.u)}" target="_blank" rel="noopener"><i class="src ${esc(l.s)}">${esc(SRC_LABEL[l.s] || '連結')}</i>${esc(l.t)}</a>` +
        (removable
          ? `<button type="button" class="rm" data-rm="${esc(l.id || i)}" aria-label="刪除這個連結" title="刪除">×</button>`
          : '') +
        `</li>`,
    )
    .join('')}</ul>`;
}

let tab = 'links'; // which "mine" tab is open: 'links' | 'photos' (kept while switching stops)

function notesSection(p) {
  const mine = notesFor(p.name);
  const photos = photosFor(p.name);
  const tabs = `<div class="mtabs" role="tablist">
    <button type="button" role="tab" data-tab="links" aria-selected="${tab === 'links'}">我的連結${mine.length ? ' ' + mine.length : ''}</button>
    <button type="button" role="tab" data-tab="photos" aria-selected="${tab === 'photos'}">我的照片${photos.length ? ' ' + photos.length : ''}</button>
  </div>`;
  if (tab === 'photos') {
    const where = photosMode() === 'cloud' ? '存在這個路書' : '存在這台裝置';
    return `<div class="mine">${tabs}
      ${
        photos.length
          ? `<div class="agg">${photos
              .map(
                (ph) =>
                  `<button type="button" class="th" data-ph="${esc(ph.id)}"><img src="${esc(ph.thumbSrc)}" alt="" loading="lazy" /></button>`,
              )
              .join('')}</div>`
          : '<p class="hint">還沒有照片。上傳的照片會直接放在這個點；在「旅程相簿」整批上傳則會自動分配。</p>'
      }
      <div class="phact"><label class="filebtn"><span>＋ 上傳照片到這裡</span><input id="popfile" type="file" accept="image/*" multiple aria-label="上傳照片到這個停靠點" /></label>
        <button type="button" class="albopen">看旅程相簿</button></div>
      <p class="hint">${where}・自動壓縮到 1600px</p>
    </div>`;
  }
  const where = notesMode() === 'cloud' ? '存在這個路書（跨裝置同步）' : '存在這台裝置的瀏覽器';
  return `<div class="mine">${tabs}
    <div class="lkh"><small>${where}</small></div>
    ${linkList(mine, { removable: true })}
    <form class="addlink" autocomplete="off">
      <input name="u" type="url" inputmode="url" placeholder="貼上 Threads／IG／FB／新聞網址" aria-label="網址" required>
      <input name="t" type="text" placeholder="備註（選填，例如：夕陽很美）" aria-label="備註" maxlength="120">
      <button type="submit">儲存</button>
    </form>
  </div>`;
}

function render() {
  const p = rt.popP;
  if (!p) return;
  const t = clockAt(kmOf(p));
  const st = status(p, t);
  const q = encodeURIComponent(p.short || p.name);
  body.innerHTML =
    `<h3>${esc(p.name)}</h3>` +
    `<div class="meta">${esc(CAT_NAME[p.cat])}・路線 ${kmOf(p).toFixed(1)} km${p.off ? '・離路線 ' + p.off + ' m' : ''}・約 <b>${fmt(t)}</b>` +
    `${st ? ` <em class="st ${st.s}">${st.txt}</em>` : ''}</div>` +
    (p.note ? `<p>${esc(p.note)}</p>` : '') +
    (p.hours ? `<p class="hr">營業／開放：${esc(p.hours)}</p>` : '') +
    (p.links ? `<div class="lkh">別人分享的照片與心得</div>` + linkList(p.links) : '') +
    notesSection(p) +
    `<p class="gm"><a href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}" target="_blank" rel="noopener">Google 地圖</a>` +
    `<a href="https://www.threads.com/search?q=${q}" target="_blank" rel="noopener">搜 Threads</a>` +
    `<a href="https://www.instagram.com/explore/search/keyword/?q=${q}" target="_blank" rel="noopener">搜 IG</a></p>`;
}

export function openPopup(p) {
  rt.popP = p;
  render();
  pop.style.display = 'block';
}

export function closePopup() {
  rt.popP = null;
  pop.style.display = 'none';
}

/** Keep the card above its pin (called every frame). */
export function positionPopup() {
  const p = rt.popP;
  const [x, y] = project(p.lon, p.lat, yOf(elevAt(p.lon, p.lat)));
  const W = cv.clientWidth;
  pop.style.left = Math.max(8, Math.min(W - pop.offsetWidth - 8, x - pop.offsetWidth / 2)) + 'px';
  pop.style.top = Math.max(8, y - pop.offsetHeight - 26) + 'px';
}

/* ---- events ---- */
pop.querySelector('.x').onclick = closePopup;
cv.addEventListener('click', closePopup);

body.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('button');
  btn.disabled = true;
  const ok = await addNote(rt.popP.name, f.u.value, f.t.value);
  btn.disabled = false;
  if (ok) {
    f.reset();
    toast('已儲存連結。');
    render();
  }
});
// Two-step delete inside the card. The artifact sandbox blocks confirm()/alert(), so we can't use a browser dialog:
// first click arms the × button ("確定刪除？"), a second click within 5 s deletes, otherwise it disarms.
let armed = null;
// Tabs, photo thumbnails and the album shortcut.
body.addEventListener('click', (e) => {
  const t = e.target.closest?.('[data-tab]');
  if (t) {
    tab = t.dataset.tab;
    render();
    return;
  }
  const th = e.target.closest?.('button.th');
  if (th) document.dispatchEvent(new CustomEvent('photo:open', { detail: th.dataset.ph }));
  if (e.target.closest?.('.albopen')) document.dispatchEvent(new CustomEvent('photo:open'));
});
body.addEventListener('change', (e) => {
  if (e.target.id !== 'popfile' || !rt.popP) return;
  uploadPhotos(e.target.files, rt.popP.name).then(render);
});

body.addEventListener('click', async (e) => {
  const btn = e.target.closest?.('button.rm');
  if (!btn) return;
  const id = btn.dataset.rm;
  if (armed?.id !== id) {
    disarm();
    armed = { id, btn, timer: setTimeout(disarm, 5000) };
    btn.classList.add('armed');
    btn.textContent = '確定刪除？';
    return;
  }
  disarm();
  // Look the note up by its stable id (not list position) so a cloud update mid-click can't delete the wrong one.
  const note = notesFor(rt.popP.name).find((n) => String(n.id) === id);
  if (note) await removeNote(note);
  render();
});
function disarm() {
  if (!armed) return;
  clearTimeout(armed.timer);
  armed.btn.classList.remove('armed');
  armed.btn.textContent = '×';
  armed = null;
}

// Re-render when notes arrive from the cloud (unless the user is typing in the form).
const rerender = () => {
  if (rt.popP && !body.contains(document.activeElement)) render();
};
onNotesChange(rerender);
onPhotosChange(rerender);
