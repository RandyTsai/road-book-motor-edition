/**
 * The planner card (stats, departure slider, key times, gate status) and the
 * functions that re-render everything after a setting changes.
 */
import { $, esc } from '../core/dom.js';
import { POIS, GATE } from '../core/data.js';
import { S, rt, route, total, inVar, kmOf } from '../core/state.js';
import { store } from '../core/store.js';
import { rideMin, gateInfo, suggestStart, clockAt, fmt, SMIN, SMAX, SUNSET } from '../model/time.js';
import { buildRoutes } from '../scene/routes.js';
import { placeLights } from '../scene/nightLights.js';
import { realMesh, skirt, setRealHeights } from '../scene/terrainReal.js';
import { layerGroup, setLayerHeights } from '../scene/terrainLayered.js';
import { buildShields, refreshCounts } from './pins.js';
import { closePopup } from './popup.js';
import { drawProfile, setScrub } from './profile.js';
import { renderGaps, renderPlan, renderRoads } from './lists.js';
import { renderReminders } from './reminders.js';
import { renderRide } from './ride.js';
import { buildTrack } from '../scene/track.js';
import { activeTrack } from '../services/tracks.js';

/** Totals for the selected variant. */
export function renderStats() {
  const pr = route().prof;
  let climb = 0;
  let ref = pr[0][1];
  let maxE = 0;
  for (const [, e] of pr) {
    maxE = Math.max(maxE, e);
    if (e > ref + 8) {
      climb += e - ref;
      ref = e;
    } else if (e < ref - 8) ref = e; // 8 m hysteresis ignores DEM noise
  }
  $('o-km').innerHTML = `${Math.round(total())}<span>km</span>`;
  $('o-t').innerHTML = `${(rideMin(total()) / 60).toFixed(1)}<span>小時</span>`;
  $('o-max').innerHTML = `${Math.round(maxE).toLocaleString()}<span>m</span>`;
  $('o-up').innerHTML = `${(Math.round(climb / 10) * 10).toLocaleString()}<span>m</span>`;
}

/** Key stops shown as time chips under the slider. */
function keyStops() {
  const out = [['大曼', GATE.km]];
  const add = (label, prefix) => {
    const p = POIS.find((x) => x.name.startsWith(prefix) && inVar(x));
    if (p) out.push([label, kmOf(p)]);
  };
  add('777', '北橫 777');
  add('礁溪', '礁溪泡溫泉');
  if (S.variant === 'coast') {
    add('漁港', '大溪漁港');
    add('Dew', '水水弎栖');
  } else {
    add('夜景', '石牌縣界');
    add('坪林', '7-Eleven 坪林');
  }
  out.push(['台北', total()]);
  return out;
}

/** Re-render everything that depends on the timetable. */
export function refreshAll() {
  const g = gateInfo();
  const sg = suggestStart();
  $('depv').textContent = fmt(S.start);
  $('dep').value = S.start;
  const pct = ((sg - SMIN) / (SMAX - SMIN)) * 100;
  $('sug').style.left = `calc(${pct}% + ${(0.5 - pct / 100) * 22}px)`; // align with the range thumb
  $('sugt').textContent = '建議 ' + fmt(sg);
  const gi = $('gate');
  if (g.w === null) {
    gi.className = 'bad';
    gi.innerHTML = `約 <b>${fmt(g.tg)}</b> 才到大曼，已錯過今天最後一班，<b>過不去</b>。`;
  } else {
    gi.className = g.win !== 720 || g.w > 75 ? 'bad' : '';
    gi.innerHTML =
      `約 <b>${fmt(g.tg)}</b> 到大曼 → 等 <b>${Math.round(g.w)}</b> 分 → <b>${fmt(g.open)}</b> 那班通過` +
      (g.win === 480 ? '（趕上 08:00 班，比計畫早）' : g.win === 1050 ? '（錯過 12:00，只能等 17:30）' : '');
  }
  $('keys').innerHTML = keyStops()
    .map(([label, k]) => {
      const t = clockAt(k);
      const pass = label === '大曼' && g.open != null;
      return `<span${t > SUNSET ? ' class="nt"' : ''}><small>${esc(label)}${pass ? ' 通過' : ''}</small>${fmt(pass ? g.open : t)}</span>`;
    })
    .join('');
  $('arr').innerHTML = `回到台北 <b>${fmt(clockAt(total()))}</b>`;
  renderPlan();
  renderGaps();
  renderRoads();
  drawProfile();
  setScrub(S.km, true);
  renderReminders();
  renderRide(); // planned times changed → re-compare with the real track
  store.set('start', S.start);
}

/** Rebuild route tubes + shields (after mode, variant, exaggeration or road toggle changes). */
export function rebuildRoutes() {
  buildRoutes();
  buildTrack(activeTrack());
  buildShields();
}

/** Show the selected terrain mode and re-place everything on it. */
export function applyMode() {
  realMesh.visible = skirt.visible = S.mode === 'real';
  layerGroup.visible = S.mode === 'layer';
  document.querySelectorAll('input[name=mode]').forEach((r) => (r.checked = r.value === S.mode));
  $('exrow').hidden = S.mode !== 'real';
  $('gaprow').hidden = S.mode !== 'layer';
  if (S.mode === 'real') setRealHeights();
  else setLayerHeights();
  rebuildRoutes();
  placeLights();
  store.set('mode', S.mode);
}

/** Switch return route (北宜 / 濱海). */
export function changeVariant() {
  if (rt.popP && !inVar(rt.popP)) closePopup();
  S.km = Math.min(S.km, total());
  $('scrub').value = Math.round((S.km / total()) * 1000);
  rebuildRoutes();
  refreshCounts();
  renderStats();
  refreshAll();
  $('vbtn').textContent = S.variant === 'beiyi' ? '北宜' : '東北角';
  $('vbtn').dataset.v = S.variant === 'beiyi' ? 'beiyi' : 'sea';
}
