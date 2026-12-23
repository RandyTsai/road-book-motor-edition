/**
 * Elevation profile (SVG) that doubles as the timeline: dragging it (or the range input under it)
 * moves the rider, the clock and the sun.
 */
import { $, esc } from '../core/dom.js';
import { D, POIS, GATE } from '../core/data.js';
import { S, vis, route, total, inVar, kmOf } from '../core/state.js';
import { atKm, roadCss } from '../scene/routes.js';
import { applySun } from '../scene/daylight.js';
import { clockAt, fmt, SUNSET } from '../model/time.js';

const svg = $('prof');
const H = 150;
const PAD = { l: 34, r: 6, t: 10, b: 22 };
let toKm = () => 0; // pixel → km for the current drawing

export function roadAt(km) {
  const r = D.roads[S.variant].find((r) => km >= r[0] && km < r[1]);
  return r ? r[4] : '';
}

export function drawProfile() {
  const W = svg.clientWidth || 360;
  const T = total();
  const pf = route().prof;
  const maxE = Math.max(1200, Math.ceil(Math.max(...pf.map((p) => p[1])) / 200) * 200);
  const sx = (k) => PAD.l + ((W - PAD.l - PAD.r) * k) / T;
  const sy = (e) => PAD.t + (H - PAD.t - PAD.b) * (1 - Math.max(e, 0) / maxE);
  let s = '';
  // shaded part after sunset
  let nightKm = null;
  for (let k = 0; k <= T; k += 1)
    if (clockAt(k) > SUNSET) {
      nightKm = k;
      break;
    }
  if (nightKm != null)
    s +=
      `<rect x="${sx(nightKm)}" y="${PAD.t}" width="${sx(T) - sx(nightKm)}" height="${H - PAD.t - PAD.b}" fill="rgba(30,40,70,.12)"/>` +
      `<text x="${sx(nightKm) + 4}" y="${H - PAD.b - 5}" style="fill:var(--ink2)">🌙 天黑後</text>`;
  // axes
  for (let e = 0; e <= maxE; e += 400)
    s += `<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${sy(e)}" y2="${sy(e)}" stroke="var(--rule)"/><text x="${PAD.l - 4}" y="${sy(e) + 3}" text-anchor="end">${e}</text>`;
  for (let k = 0; k <= T; k += 50) s += `<text x="${sx(k)}" y="${H - 6}" text-anchor="middle">${k}</text>`;
  // the profile
  const d = pf.map((p, i) => (i ? 'L' : 'M') + sx(p[0]).toFixed(1) + ' ' + sy(p[1]).toFixed(1)).join('');
  s += `<path d="${d}L${sx(T)} ${sy(0)}L${sx(0)} ${sy(0)}Z" fill="rgba(226,72,43,.12)"/><path d="${d}" fill="none" stroke="var(--red)" stroke-width="1.6"/>`;
  // road colour strip
  if (vis.roads)
    for (const r of D.roads[S.variant]) {
      const b = Math.min(r[1], T);
      s += `<rect x="${sx(r[0])}" y="${H - PAD.b - 3}" width="${Math.max(1, sx(b) - sx(r[0]))}" height="4" fill="${roadCss(r)}"><title>${esc(r[4])}</title></rect>`;
    }
  // recommended fuel stops
  for (const p of POIS.filter((p) => p.cat === 'gas' && p.rec && inVar(p)))
    s += `<rect x="${sx(kmOf(p)) - 3}" y="${H - PAD.b + 1}" width="6" height="6" rx="1" fill="var(--gas)"/>`;
  // gate
  const gx = sx(GATE.km);
  s += `<line x1="${gx}" x2="${gx}" y1="${PAD.t + 10}" y2="${H - PAD.b}" stroke="var(--red)" stroke-width="1.5" stroke-dasharray="3 2"/><text x="${gx + 4}" y="${PAD.t + 20}" style="fill:var(--red)">大曼</text>`;
  // waypoints A–E
  for (const p of POIS.filter((p) => p.cat === 'wp' && inVar(p))) {
    const x = sx(kmOf(p));
    s +=
      `<line x1="${x}" x2="${x}" y1="${PAD.t + 8}" y2="${H - PAD.b}" stroke="var(--ink)" stroke-dasharray="2 2" opacity=".3"/>` +
      `<circle cx="${x}" cy="${PAD.t + 1}" r="7" fill="var(--ink)"/><text x="${x}" y="${PAD.t + 4.5}" text-anchor="middle" style="fill:var(--bg);font-weight:700">${esc(p.letter)}</text>`;
  }
  // cursor
  const c = atKm(S.km);
  s += `<line x1="${sx(S.km)}" x2="${sx(S.km)}" y1="${PAD.t}" y2="${H - PAD.b}" stroke="var(--ink)"/><circle cx="${sx(S.km)}" cy="${sy(c.e)}" r="4.5" fill="#fff" stroke="var(--red)" stroke-width="2.5"/>`;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = s;
  toKm = (px) => ((px - PAD.l) / (W - PAD.l - PAD.r)) * T;
}

/**
 * Move the timeline to km. `quiet` skips redrawing the profile (caller redraws).
 */
export function setScrub(km, quiet = false) {
  S.km = Math.max(0, Math.min(total(), km));
  if (!quiet) {
    $('scrub').value = Math.round((S.km / total()) * 1000);
    drawProfile();
  }
  const c = atKm(S.km);
  const t = clockAt(S.km);
  $('scrubinfo').innerHTML = `<b>${S.km.toFixed(1)} km</b>・海拔 <b>${Math.round(c.e)} m</b>・約 <b>${fmt(t)}</b>・${esc(roadAt(S.km))}`;
  $('rider').querySelector('span').textContent = fmt(t);
  applySun(t);
}

/* ---- events ---- */
new ResizeObserver(() => drawProfile()).observe(svg);
let dragging = false;
const fromPointer = (e) => {
  const r = svg.getBoundingClientRect();
  setScrub(toKm((e.clientX - r.left) * (svg.viewBox.baseVal.width / r.width)));
};
svg.addEventListener('pointerdown', (e) => {
  dragging = true;
  svg.setPointerCapture(e.pointerId);
  fromPointer(e);
});
svg.addEventListener('pointermove', (e) => dragging && fromPointer(e));
svg.addEventListener('pointerup', () => (dragging = false));
$('scrub').addEventListener('input', (e) => setScrub((e.target.value / 1000) * total()));
