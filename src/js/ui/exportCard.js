/**
 * "帶走路線" card: GPX download/copy, fly-through, and backup of the rider's saved links.
 */
import { $, toast } from '../core/dom.js';
import { S } from '../core/state.js';
import { buildGpx } from '../model/gpx.js';
import { saveFile, canDownloadViaHost } from '../services/downloads.js';
import { exportNotes, importNotes, syncLocalToCloud, localCount, notesMode, onNotesChange } from '../services/notes.js';
import { startTour } from '../scene/tour.js';

export function initExportCard() {
  $('gpxdl').addEventListener('click', async () => {
    const ok = await saveFile((S.variant === 'beiyi' ? 'moto0102_beiyi' : 'moto0102_coast') + '.gpx', buildGpx(), 'application/gpx+xml');
    if (ok && !canDownloadViaHost()) toast('已開始下載 GPX；若沒反應，改用「複製 GPX」。');
  });
  $('gpxcp').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildGpx());
      toast('GPX 已複製，貼到記事本存成 .gpx 即可匯入導航。');
    } catch (e) {
      toast('無法存取剪貼簿。');
    }
  });
  $('tourbtn').addEventListener('click', () => startTour(false));
  $('recbtn').addEventListener('click', () => startTour(true));

  /* saved links backup */
  $('notesexp').addEventListener('click', () => saveFile('moto0102_my_links.json', exportNotes(), 'application/json'));
  $('notescp').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(exportNotes());
      toast('已複製我的連結（JSON）。');
    } catch (e) {
      toast('無法存取剪貼簿。');
    }
  });
  $('notesimp').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const n = await importNotes(await f.text());
    toast(`已匯入 ${n} 個連結。`);
    e.target.value = '';
  });
  $('notessync').addEventListener('click', async () => {
    const n = await syncLocalToCloud();
    toast(n ? `已把 ${n} 個本機連結同步到路書。` : '沒有需要同步的連結。');
  });
  const status = () => {
    $('notesmode').textContent =
      notesMode() === 'cloud' ? '我的連結會存在這個路書裡，跨裝置同步。' : '我的連結存在這台裝置的瀏覽器；可用匯出／匯入搬到其他裝置。';
    $('notessync').hidden = !(notesMode() === 'cloud' && localCount() > 0);
  };
  onNotesChange(status);
  status();
}
