/**
 * HTML overlay on top of the canvas: POI pins, place names, road shields, the rider's photos and the rider marker.
 * Positions are re-projected every frame; labels that would overlap are hidden (dots stay).
 */
import { POIS, D } from '../core/data.js';
import { S, vis, rt, inVar, kmOf, total } from '../core/state.js';
import { $, esc } from '../core/dom.js';
import { yOf, elevAt } from '../core/heights.js';
import { cv, project } from '../scene/renderer.js';
import { atKm } from '../scene/routes.js';
import { clockAt, gateInfo, fmt } from '../model/time.js';
import { CAT_COLOR } from '../core/categories.js';
import { openPopup, positionPopup } from './popup.js';
import { noteCounts } from '../services/notes.js';
import { allPhotos, photoCounts } from '../services/photos.js';

const layer = $('pins');
const rider = $('rider');

/* ---- POI pins ---- */
for (const p of POIS) {
  const b = document.createElement('button');
  b.className = 'pin ' + p.cat;
  b.style.setProperty('--c', CAT_COLOR[p.cat]);
  b.innerHTML =
    (p.cat === 'wp' ? `<i>${esc(p.letter)}</i>` : '<i></i>') +
    `<span><b>${esc(p.short || p.name)}</b><small></small></span><u class="nb" hidden></u>`;
  b.setAttribute('aria-label', p.name);
  b.onclick = (e) => {
    e.stopPropagation();
    openPopup(p);
  };
  layer.appendChild(b);
  p.el = b;
  p.timeEl = b.querySelector('small');
  p.badgeEl = b.querySelector('.nb');
}

/* ---- place names ---- */
const places = D.places.map((p) => {
  const el = document.createElement('div');
  el.className = 'pin place';
  el.innerHTML = `<span>${esc(p.name)}</span>`;
  layer.appendChild(el);
  return { ...p, el };
});

/* ---- road shields (blue 省道 shield / white 縣道 plate) ---- */
export const shieldHTML = (r) =>
  r[2] === 'p' ? `<span class="shd p"><b>${esc(r[3])}</b></span>` : r[2] === 'c' ? `<span class="shd c"><b>${esc(r[3])}</b></span>` : '';
let shields = [];
export function buildShields() {
  shields.forEach((s) => s.el.remove());
  shields = [];
  for (const r of D.roads[S.variant]) {
    if (r[2] === 'u') continue;
    const end = Math.min(r[1], total());
    const len = end - r[0];
    const n = Math.max(1, Math.round(len / 45)); // one shield per ~45 km
    for (let i = 0; i < n; i++) {
      const c = atKm(r[0] + (len * (i + 0.5)) / n);
      const el = document.createElement('div');
      el.className = 'shield';
      el.innerHTML = shieldHTML(r);
      el.title = r[4];
      layer.appendChild(el);
      shields.push({ el, lon: c.lon, lat: c.lat });
    }
  }
}

/** Counts in the layer panel. */
export function refreshCounts() {
  for (const c of ['sign', 'scenic', 'cafe', 'store', 'gas']) $('n-' + c).textContent = POIS.filter((p) => p.cat === c && inVar(p)).length;
}

/** Small badge on pins: number of saved links + photos. */
export function refreshBadges() {
  const counts = noteCounts();
  const pc = photoCounts();
  for (const p of POIS) {
    const n = (counts.get(p.name) || 0) + (pc.get(p.name) || 0);
    p.badgeEl.hidden = !n;
    p.badgeEl.textContent = n;
  }
}

/* ---- photo markers: round thumbnails where photos were taken (GPS) ---- */
let photoMarks = [];
/** Rebuild photo markers after the photo list changes (called from main.js). */
export function syncPhotoMarkers() {
  for (const m of photoMarks) m.el.remove();
  photoMarks = allPhotos()
    .filter((ph) => (ph.how === 'gps' || ph.how === 'track') && ph.lat != null)
    .map((ph) => {
      const el = document.createElement('button');
      el.className = 'phm';
      el.title = ph.poi || '照片';
      el.innerHTML = `<img src="${esc(ph.thumbSrc)}" alt="" loading="lazy" />`;
      el.onclick = (e) => {
        e.stopPropagation();
        document.dispatchEvent(new CustomEvent('photo:open', { detail: ph.id }));
      };
      layer.prepend(el); // under the stop pins
      return { lon: ph.lon, lat: ph.lat, el };
    });
}

/* ---- per-frame placement ---- */
function place(el, x, y, z, show) {
  if (!show || z > 1 || x < -60 || y < -60 || x > cv.clientWidth + 60 || y > cv.clientHeight + 60) {
    el.style.display = 'none';
    return false;
  }
  el.style.display = '';
  el.style.transform = `translate(${x}px,${y}px)`;
  return true;
}
const overlaps = (boxes, b) => boxes.some((a) => !(b[2] < a[0] || b[0] > a[2] || b[3] < a[1] || b[1] > a[3]));

export function renderOverlay() {
  const boxes = [];
  // shields first: they're the least likely to be read elsewhere
  for (const s of shields) {
    const [x, y, z] = project(s.lon, s.lat, yOf(elevAt(s.lon, s.lat)) + 0.25);
    if (!place(s.el, x, y, z, vis.roads && vis.route)) continue;
    const b = [x - 16, y - 14, x + 16, y + 14];
    const hit = overlaps(boxes, b);
    s.el.style.visibility = hit ? 'hidden' : '';
    if (!hit) boxes.push(b);
  }
  const g = gateInfo();
  const order = POIS.filter(inVar).sort((a, b) => (b.cat === 'wp') - (a.cat === 'wp') || b.pri - a.pri);
  for (const p of POIS) if (!inVar(p)) p.el.style.display = 'none';
  for (const p of order) {
    const [x, y, z] = project(p.lon, p.lat, yOf(elevAt(p.lon, p.lat)) + 0.15);
    if (!place(p.el, x, y, z, vis[p.cat])) continue;
    p.timeEl.textContent = p.gate ? (g.open != null ? fmt(g.tg) + ' 到・' + fmt(g.open) + ' 過' : '過不去') : fmt(clockAt(kmOf(p)));
    if (p.pri > 1 || p.cat === 'wp') {
      const w = (p.short || p.name).length * 14 + 56;
      const b = [x - w / 2, y - 40, x + w / 2, y - 12];
      const hit = overlaps(boxes, b);
      p.el.classList.toggle('nolabel', hit && p.cat !== 'wp');
      if (!hit || p.cat === 'wp') boxes.push(b);
    } else p.el.classList.add('nolabel');
  }
  for (const m of photoMarks) {
    const [x, y, z] = project(m.lon, m.lat, yOf(elevAt(m.lon, m.lat)) + 0.1);
    place(m.el, x, y, z, vis.photos);
  }
  for (const p of places) {
    const [x, y, z] = project(p.lon, p.lat, yOf(elevAt(p.lon, p.lat)) + 0.3);
    if (!place(p.el, x, y, z, vis.place)) continue;
    const w = p.name.length * 13 + 10;
    p.el.style.visibility = overlaps(boxes, [x - w / 2, y - 22, x + w / 2, y - 4]) ? 'hidden' : '';
  }
  const c = atKm(S.km);
  const [rx, ry] = project(c.lon, c.lat, yOf(elevAt(c.lon, c.lat)) + 0.2);
  rider.style.transform = `translate(${rx}px,${ry}px)`;
  if (rt.popP) positionPopup();
}
