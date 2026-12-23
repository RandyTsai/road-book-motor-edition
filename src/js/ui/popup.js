/**
 * The stop card that opens when a pin (or a timetable row) is clicked:
 * description, hours, the curated links found by research, the rider's own saved links
 * ("我的連結" — add any https URL) and quick search buttons.
 */
import { $, esc, isSafeUrl, toast } from '../core/dom.js';
import { rt, kmOf } from '../core/state.js';
import { yOf, elevAt } from '../core/heights.js';
import { cv, project } from '../scene/renderer.js';
import { clockAt, fmt, status } from '../model/time.js';
import { CAT_NAME, SRC_LABEL } from '../core/categories.js';
import { notesFor, addNote, removeNote, notesMode, onNotesChange } from '../services/notes.js';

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

function notesSection(p) {
  const mine = notesFor(p.name);
  const where = notesMode() === 'cloud' ? '存在這個路書（跨裝置同步）' : '存在這台裝置的瀏覽器';
  return `<div class="mine">
    <div class="lkh">我的連結 <small>${mine.length ? mine.length + ' 則・' : ''}${where}</small></div>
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
body.addEventListener('click', async (e) => {
  const i = e.target.dataset?.rm;
  if (i == null) return;
  // Look the note up by its stable id (not list position) so a cloud update mid-click can't delete the wrong one.
  const note = notesFor(rt.popP.name).find((n) => String(n.id) === i);
  if (note && confirm(`刪除這個連結？\n${note.t || note.u}`)) await removeNote(note);
  render();
});

// Re-render when notes arrive from the cloud (unless the user is typing in the form).
onNotesChange(() => {
  if (rt.popP && !body.contains(document.activeElement)) render();
});
