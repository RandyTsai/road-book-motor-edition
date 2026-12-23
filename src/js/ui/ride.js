/**
 * Side-panel card "騎乘紀錄": import a GPX from Strava / Garmin / OsmAnd after the ride, then
 *  - draw the real track on the map (scene/track.js, layer 實際軌跡),
 *  - compare arrival times and stay lengths with the plan, stop by stop,
 *  - re-place photos that had no GPS using the real track (services/photos.js).
 */
import { $, esc, toast } from '../core/dom.js';
import { S } from '../core/state.js';
import { POIS } from '../core/data.js';
import { fmt } from '../model/time.js';
import { summarize, compareWithPlan } from '../model/track.js';
import { buildTrack } from '../scene/track.js';
import { flyTo } from '../scene/camera.js';
import { allTracks, activeMeta, activeTrack, setActive, importGpx, removeTrack, onTracksChange, tracksMode } from '../services/tracks.js';
import { replaceWithTrack } from '../services/photos.js';

const card = $('ride');
let armed = false; // two-step delete

/** "+12 分" / "−5 分" / "準時" with a class for colour. */
function diffHTML(min) {
  if (min == null) return '<td class="na">—</td>';
  const m = Math.round(min);
  if (Math.abs(m) <= 5) return '<td class="ok">準時</td>';
  return `<td class="${m > 0 ? 'late' : 'early'}">${m > 0 ? '+' : '−'}${Math.abs(m)} 分</td>`;
}
const hm = (min) => (min >= 60 ? `${Math.floor(min / 60)} 小時 ${Math.round(min % 60)} 分` : `${Math.round(min)} 分`);
/** Compact duration for the number tiles: 6:28 */
const hmm = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const clock = (ms) => (ms ? fmt(new Date(ms).getHours() * 60 + new Date(ms).getMinutes()) : '—');

function intro() {
  return `<ol class="steps">
      <li><b>出發前</b>：手機開 Strava（或 Garmin、OsmAnd）按「開始記錄」，再開 Google Maps 導航。記錄會在背景進行。</li>
      <li><b>騎乘中</b>：休息時打開路書，按地圖下方「📍 我在哪」看自己在哪一段。</li>
      <li><b>騎完後</b>：從 Strava 匯出 GPX，按下面的按鈕匯入。</li>
    </ol>`;
}

export function renderRide() {
  const tracks = allTracks();
  const m = activeMeta();
  const tr = activeTrack();
  const where =
    tracksMode() === 'cloud' ? '軌跡存在這個路書，分享對象都看得到。' : '軌跡存在這台裝置的瀏覽器，只有你看得到。原始 GPX 不會上傳。';
  const importBtn = `<label class="filebtn ${m ? '' : 'pri'}"><span>${m ? '匯入另一個 GPX' : '＋ 匯入 GPX 軌跡'}</span>
      <input id="gpxin" type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" aria-label="匯入 GPX 軌跡" /></label>`;

  if (!m) {
    card.innerHTML = `<h2>騎乘紀錄</h2>${intro()}<div class="btns">${importBtn}</div><p class="srcnote">${where}</p>`;
    return;
  }
  if (!tr) {
    card.innerHTML = `<h2>騎乘紀錄</h2><p class="srcnote">讀取軌跡中…</p>`;
    return;
  }

  const sum = summarize(tr);
  const rows = sum.timed ? compareWithPlan(tr) : [];
  const last = rows[rows.length - 1];
  const sel =
    tracks.length > 1
      ? `<select id="trksel" aria-label="選擇軌跡">${tracks
          .map((t) => `<option value="${esc(t.id)}"${t.id === m.id ? ' selected' : ''}>${esc(t.name)}（${t.km.toFixed(0)} km）</option>`)
          .join('')}</select>`
      : `<b class="trkname">${esc(m.name)}</b>`;

  const table = rows.length
    ? `<table class="cmp"><thead><tr><th>停靠點</th><th>預估</th><th>實際</th><th>差</th><th>停留 實際／預估</th></tr></thead><tbody>${rows
        .map((r, i) => {
          const first = i === 0; // the start: compare departure instead of arrival
          const planT = first ? S.start : r.plan;
          const realT = first ? r.leave : r.arrive;
          const stay = !first && r.arrive != null && r.leave != null ? hm(r.leave - r.arrive) : '—';
          return `<tr data-i="${r.p.i}" tabindex="0"><td>${r.p.letter ? `<i class="wpd">${esc(r.p.letter)}</i>` : ''}${esc(r.p.short || r.p.name)}${first && !/出發/.test(r.p.short || r.p.name) ? '<small>出發</small>' : ''}</td>
            <td>${fmt(planT)}</td><td>${realT == null ? '<span class="na">沒經過</span>' : fmt(realT)}</td>${diffHTML(realT == null ? null : realT - planT)}
            <td>${first ? '' : `${stay}／${r.planStay ? r.planStay + ' 分' : '—'}`}</td></tr>`;
        })
        .join('')}</tbody></table>`
    : '<p class="srcnote">這份 GPX 沒有時間資料，只能顯示路線，無法比對時間。</p>';

  const endDiff = last && last.arrive != null ? last.arrive - last.plan : null;
  const verdict =
    endDiff == null
      ? ''
      : Math.abs(endDiff) <= 5
        ? '和計畫幾乎一樣準時回到終點。'
        : `比計畫${endDiff > 0 ? '晚' : '早'} ${hm(Math.abs(endDiff))} 回到終點。`;

  card.innerHTML = `<h2>騎乘紀錄</h2>
    <div class="trkhead">${sel}</div>
    <div class="trknums">
      <div><label>實際里程</label><output>${sum.km.toFixed(0)}<small>km</small></output></div>
      <div><label>移動時間</label><output>${hmm(sum.moving)}<small>小時</small></output></div>
      <div><label>出發</label><output>${clock(sum.start)}</output></div>
      <div><label>結束</label><output>${clock(sum.end)}</output></div>
    </div>
    ${verdict ? `<p class="verdict">${verdict}</p>` : ''}
    ${table}
    <p class="srcnote">地圖上深藍綠色的線是實際軌跡（圖層「實際軌跡」）。點表格的列，地圖會飛到該停靠點。${esc(where)}</p>
    <div class="btns">${importBtn}${m.editable ? `<button type="button" id="trkdel" class="rm">刪除這個軌跡</button>` : ''}</div>`;
}

/* ------------------------------------------------------------------ events */

card.addEventListener('change', async (e) => {
  if (e.target.id === 'trksel') return setActive(e.target.value);
  if (e.target.id !== 'gpxin' || !e.target.files[0]) return;
  const file = e.target.files[0];
  e.target.value = '';
  try {
    toast('讀取 GPX 中…');
    const { track, offRoute } = await importGpx(file);
    const moved = await replaceWithTrack(track);
    const msg = [`已匯入「${track.name}」，${track.pts.length} 個點、${track.pts[track.pts.length - 1].km.toFixed(0)} km`];
    if (moved) msg.push(`${moved} 張照片改用實際軌跡重新歸位`);
    if (offRoute > 0.5) msg.push('注意：這份軌跡大部分不在這條路線上，確定是這趟的 GPX 嗎？');
    toast(msg.join('；') + '。');
  } catch (err) {
    toast(
      err?.message === 'no points'
        ? '這個檔案裡找不到軌跡點，請確認是 GPX 檔。'
        : '匯入失敗：' + (err?.message || err?.code || '請再試一次'),
    );
  }
});

card.addEventListener('click', async (e) => {
  const tr = e.target.closest('tr[data-i]');
  if (tr) {
    flyTo(POIS[+tr.dataset.i]);
    return;
  }
  if (e.target.id !== 'trkdel') return;
  if (!armed) {
    armed = true;
    e.target.classList.add('armed');
    e.target.textContent = '確定刪除？';
    setTimeout(() => {
      armed = false;
      if (e.target.isConnected) {
        e.target.classList.remove('armed');
        e.target.textContent = '刪除這個軌跡';
      }
    }, 5000);
    return;
  }
  armed = false;
  try {
    await removeTrack(activeMeta());
    toast('軌跡已刪除。');
  } catch (err) {
    toast('刪除失敗：' + (err?.message || '請稍後再試'));
  }
});
card.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.matches('tr[data-i]') && e.target.click());

onTracksChange(() => {
  buildTrack(activeTrack());
  renderRide();
});
