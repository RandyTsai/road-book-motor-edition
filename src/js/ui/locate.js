/**
 * 「📍 我在哪」— live position while riding (the blue dot).
 *
 * How it works: the phone's GPS chip computes the position; the browser exposes it to web pages
 * through the Geolocation API. `watchPosition` calls us back every time the position changes.
 * Nothing is sent anywhere and nothing is recorded — the full ride track comes from the GPX
 * import afterwards (ui/ride.js).
 *
 * Browsers only deliver positions while the page is visible, so we stop on `visibilitychange`
 * and resume when the rider opens the page again. Pages must be served over https (GitHub Pages
 * is fine). The claude.ai artifact frame does not allow geolocation at all, so there we explain
 * how to open the standalone version.
 */
import { $, esc, toast } from '../core/dom.js';
import { POIS, GATE } from '../core/data.js';
import { inVar, kmOf } from '../core/state.js';
import { yOf, elevAt } from '../core/heights.js';
import { project } from '../scene/renderer.js';
import { flyTo } from '../scene/camera.js';
import { rideMin, status, fmt } from '../model/time.js';
import { nearestOnRoute } from '../model/photoPlace.js';

const btn = $('locbtn');
const dot = $('me');
const info = $('locinfo');
let watchId = null; // active watchPosition id
let wanted = false; // rider turned it on (we pause while the page is hidden)
let fix = null; // last position {lat, lon, acc, t}
let flown = false;

const nowTod = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/** Text for the info chip: where on the route, next stop, next fuel, the 大曼 gate. */
function describe(p) {
  const on = nearestOnRoute(p);
  const acc = p.acc > 100 ? `（精度約 ${Math.round(p.acc)} m，訊號較弱）` : '';
  if (on.d > 2) return `<b>不在路線上</b>：離計畫路線約 ${on.d.toFixed(1)} km${acc}`;
  const km = on.km;
  const now = nowTod();
  const ahead = POIS.filter((s) => inVar(s) && kmOf(s) > km + 0.2).sort((a, b) => kmOf(a) - kmOf(b));
  const lines = [`<b>路線 ${km.toFixed(1)} km</b>・離路線 ${Math.round(on.d * 1000)} m${acc}`];

  const next = ahead.find((s) => s.cat === 'wp' || s.plan);
  if (next) lines.push(`下一站 <b>${esc(next.short || next.name)}</b>：還有 ${(kmOf(next) - km).toFixed(0)} km`);

  const gas = ahead.find((s) => s.cat === 'gas' && s.rec);
  if (gas) {
    const eta = now + rideMin(kmOf(gas)) - rideMin(km);
    const st = status(gas, eta);
    lines.push(
      `下個加油站 <b>${esc(gas.short || gas.name)}</b>：${(kmOf(gas) - km).toFixed(0)} km${st ? `・預估 ${fmt(eta)} 到，${esc(st.txt)}` : ''}`,
    );
  }

  if (km < GATE.km) {
    const eta = now + rideMin(GATE.km) - rideMin(km);
    const win = GATE.win.find(([, close]) => eta <= close);
    lines.push(
      `大曼管制：${(GATE.km - km).toFixed(0)} km，預估 ${fmt(eta)} 到・` +
        (win ? `可趕上 <b>${fmt(win[0])}–${fmt(win[1])}</b> 那班` : '<b>今天的放行時段都趕不上了</b>'),
    );
  }
  return lines.join('<br>');
}

function onPos(pos) {
  const c = pos.coords;
  fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: pos.timestamp };
  info.innerHTML =
    describe(fix) +
    `<small>更新於 ${new Date(fix.t).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false })}</small>`;
  info.hidden = false;
  dot.hidden = false;
  if (!flown) {
    flown = true;
    flyTo(fix);
  }
}

function onErr(err) {
  if (err.code === 1) {
    const inArtifact = !!window.claude || /claude\.ai|claudeusercontent/.test(location.hostname);
    toast(
      inArtifact
        ? 'claude.ai 上的路書不能使用定位。請用 GitHub Pages 或手機瀏覽器打開單檔版本（README「我在哪」一節有步驟）。'
        : '定位被拒絕：請到瀏覽器網址列的設定（鎖頭圖示）允許這個網站使用位置，再按一次。',
    );
    stop();
  } else if (err.code === 2) toast('暫時收不到定位訊號（山區、隧道常見），會繼續嘗試。');
  else toast('定位逾時，會繼續嘗試。');
}

function start() {
  if (!('geolocation' in navigator)) return toast('這個瀏覽器不支援定位。');
  if (watchId != null) return;
  watchId = navigator.geolocation.watchPosition(onPos, onErr, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
}
function pause() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
}
function stop() {
  wanted = false;
  pause();
  btn.classList.remove('on');
  btn.textContent = '📍 我在哪';
  info.hidden = true;
  dot.hidden = true;
}

btn.addEventListener('click', () => {
  if (wanted) return stop();
  wanted = true;
  flown = false;
  btn.classList.add('on');
  btn.textContent = '📍 定位中（再按停止）';
  info.hidden = false;
  info.innerHTML = '正在取得位置…第一次使用時，瀏覽器會詢問是否允許。';
  start();
});
info.addEventListener('click', () => fix && flyTo(fix));

// browsers stop delivering positions in the background anyway; pause and resume explicitly
document.addEventListener('visibilitychange', () => {
  if (!wanted) return;
  if (document.hidden) pause();
  else {
    flown = false; // re-centre on the fresh position when the rider opens the page again
    start();
  }
});

/** Per-frame: keep the blue dot on the map (called from main.js). */
export function placeMe() {
  if (!fix || dot.hidden) return;
  const [x, y, z] = project(fix.lon, fix.lat, yOf(elevAt(fix.lon, fix.lat)) + 0.2);
  dot.style.display = z > 1 ? 'none' : '';
  dot.style.transform = `translate(${x}px,${y}px)`;
}
