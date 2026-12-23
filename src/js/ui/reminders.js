/**
 * "騎前提醒" panel: live summary of the plan, the curated reminders (大曼, 補給, 裝備 …)
 * and editable stay times for each planned stop.
 */
import { $, esc } from '../core/dom.js';
import { D, POIS } from '../core/data.js';
import { S, total, kmOf } from '../core/state.js';
import { store } from '../core/store.js';
import { gateInfo, suggestStart, clockAt, fmt, stops, stayOf } from '../model/time.js';
import { linkList } from './popup.js';
import { refreshAll } from './refresh.js';

const box = $('remc');

export function renderReminders() {
  const g = gateInfo();
  const sg = suggestStart();
  let h =
    `<p class="now">${g.w === null ? '⚠ 照現在出發時間過不了大曼。' : `照現在的時間表：<b>${fmt(g.tg)}</b> 到大曼、<b>${fmt(g.open)}</b> 通過，${fmt(clockAt(total()))} 回到台北。`}` +
    `${S.start !== sg ? ` <button class="aps" type="button">套用建議出發 ${fmt(sg)}</button>` : ''}</p>`;
  for (const r of D.remind) {
    if (r.v && r.v !== S.variant) continue;
    const gateLinks = r.links ? POIS.find((p) => p.gate)?.links : null;
    h += `<details class="rs" ${r.id === 'daman' || r.id === 'supply' ? 'open' : ''}><summary>${esc(r.t)}</summary><ul>${r.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>${gateLinks ? linkList(gateLinks) : ''}</details>`;
  }
  const list = stops().sort((a, b) => kmOf(a) - kmOf(b));
  h +=
    `<details class="rs" open><summary>各點停留時間（可調，時間表會跟著算）</summary><div class="stays">` +
    list
      .map(
        (p) =>
          `<label><span>${esc(p.short || p.name)}${p.tip ? `<small>${esc(p.tip)}</small>` : ''}</span>` +
          `<input type="number" min="0" max="240" step="5" value="${stayOf(p)}" data-n="${esc(p.name)}" inputmode="numeric"> 分</label>`,
      )
      .join('') +
    `</div><button class="rst" type="button">恢復預設</button></details>`;
  // keep each <details> open/closed as the user left it
  const open = [...box.querySelectorAll('details')].map((d) => d.open);
  box.innerHTML = h;
  if (open.length) box.querySelectorAll('details').forEach((d, i) => i < open.length && (d.open = open[i]));
}

box.addEventListener('change', (e) => {
  const name = e.target.dataset?.n;
  if (name == null) return;
  const wasSuggested = S.start === suggestStart();
  S.stays[name] = Math.max(0, +e.target.value || 0);
  store.set('stays', S.stays);
  if (wasSuggested) S.start = suggestStart(); // keep following the suggestion
  refreshAll();
});
box.addEventListener('click', (e) => {
  if (e.target.classList.contains('rst')) {
    S.stays = {};
    store.set('stays', {});
    S.start = suggestStart();
    refreshAll();
  }
  if (e.target.classList.contains('aps')) {
    S.start = suggestStart();
    refreshAll();
  }
});
$('rembtn').addEventListener('click', () => $('rembtn').setAttribute('aria-expanded', $('rem').classList.toggle('open')));
$('remx').addEventListener('click', () => {
  $('rem').classList.remove('open');
  $('rembtn').setAttribute('aria-expanded', false);
});
