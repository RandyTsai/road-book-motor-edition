/**
 * Side-panel lists: fuel gaps, timetable (沿途時間表) and roads travelled (行經道路).
 */
import { $, esc } from '../core/dom.js';
import { D, POIS } from '../core/data.js';
import { S, total, inVar, kmOf } from '../core/state.js';
import { clockAt, fmt, status, stayOf, sim, gateInfo, SUNSET } from '../model/time.js';
import { roadCss, atKm } from '../scene/routes.js';
import { flyTo } from '../scene/camera.js';
import { CAT_NAME, CAT_COLOR } from '../core/categories.js';
import { shieldHTML } from './pins.js';
import { openPopup } from './popup.js';
import { setScrub } from './profile.js';

/* ---- fuel gaps ---- */
export function renderGaps() {
  const range = +$('range').value;
  $('rangev').textContent = range + ' km';
  const stops = POIS.filter((p) => p.cat === 'gas' && p.rec && inVar(p)).sort((a, b) => kmOf(a) - kmOf(b));
  const pts = [{ short: '出發（加滿）', km: 0 }, ...stops, { short: '台北', km: total() }];
  let h = '';
  for (let i = 1; i < pts.length; i++) {
    const d = kmOf(pts[i]) - kmOf(pts[i - 1]);
    const st = pts[i].cat ? status(pts[i], clockAt(kmOf(pts[i]))) : null;
    h +=
      `<div class="gap${d > range * 0.5 ? ' bad' : ''}"><span>→ ${esc(pts[i].short || pts[i].name)}${st ? ` <em class="st">${st.txt}</em>` : ''}</span>` +
      `<div class="bar"><i style="width:${Math.min(100, (d / range) * 100)}%"></i></div><span>${d.toFixed(0)} km</span></div>`;
  }
  $('gaps').innerHTML = h;
}
$('range').addEventListener('input', renderGaps);

/* ---- timetable ---- */
export function renderPlan() {
  const g = gateInfo();
  const s = sim();
  const rows = POIS.filter((p) => inVar(p) && (p.cat === 'wp' || p.pri > 1 || p.plan)).sort((a, b) => kmOf(a) - kmOf(b));
  $('plan').innerHTML = rows
    .map((p) => {
      const t = clockAt(kmOf(p));
      const st = status(p, t);
      const dot =
        p.cat === 'wp'
          ? `<span class="d wpd" style="--c:var(--ink)">${esc(p.letter)}</span>`
          : `<span class="d" style="--c:${CAT_COLOR[p.cat]}"></span>`;
      const gateTxt = p.gate && g.open != null ? `${fmt(g.tg)} 到、等 ${Math.round(g.w)} 分、<b>${fmt(g.open)} 放行</b>・` : '';
      const waitTxt = s.wait.get(p.name) ? '等開門 ' + Math.round(s.wait.get(p.name)) + ' 分・' : '';
      const stayTxt = stayOf(p) && !s.skip.has(p.name) ? '・停 ' + stayOf(p) + ' 分' : '';
      return (
        `<li tabindex="0" data-i="${p.i}"><time${t > SUNSET ? ' class="nt"' : ''}>${fmt(t)}</time>${dot}` +
        `<div><b>${esc(p.name)}</b>${st ? ` <em class="st ${st.s}">${st.txt}</em>` : ''}` +
        `<small>${gateTxt}${waitTxt}${kmOf(p).toFixed(0)} km・${esc(CAT_NAME[p.cat])}${stayTxt}${p.hours ? '・' + esc(p.hours) : ''}</small></div></li>`
      );
    })
    .join('');
}
$('plan').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const p = POIS[+li.dataset.i];
  flyTo(p);
  openPopup(p);
  setScrub(kmOf(p));
});
$('plan').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.click());

/* ---- roads travelled ---- */
export function renderRoads() {
  $('roads').innerHTML = D.roads[S.variant]
    .map((r, i) => {
      const end = Math.min(r[1], total());
      const badge = r[2] === 'u' ? '<span class="shd u">市區</span>' : shieldHTML(r);
      return (
        `<li tabindex="0" data-i="${i}"><span class="rsw" style="--c:${roadCss(r)}"></span>${badge}` +
        `<div><b>${esc(r[4])}</b><small>${r[0].toFixed(0)}–${end.toFixed(0)} km・${(end - r[0]).toFixed(1)} km・${fmt(clockAt(r[0]))}–${fmt(clockAt(end))}</small></div></li>`
      );
    })
    .join('');
}
$('roads').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  const r = D.roads[S.variant][+li.dataset.i];
  const c = atKm((r[0] + Math.min(r[1], total())) / 2);
  flyTo({ lon: c.lon, lat: c.lat });
  setScrub(r[0]);
});
$('roads').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.click());
