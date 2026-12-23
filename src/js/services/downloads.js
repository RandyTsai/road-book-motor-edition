/**
 * Saving a generated file (GPX, recording, notes backup).
 * Inside a claude.ai artifact the viewer blocks normal downloads, so the `downloads` capability is used
 * when available; in the standalone HTML / GitHub Pages a regular <a download> works.
 */
import { toast } from '../core/dom.js';

let downloads = null;
try {
  window.claude
    ?.use?.('downloads')
    .then((d) => (downloads = d))
    .catch(() => {});
} catch (e) {
  /* not running inside claude.ai */
}

export const canDownloadViaHost = () => !!downloads;

/** @returns {Promise<boolean>} */
export async function saveFile(filename, data, type) {
  if (downloads) {
    try {
      await downloads.save({ filename, data });
      toast('已存檔：' + filename);
      return true;
    } catch (e) {
      toast('沒有存檔（可能被取消）。');
      return false;
    }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch (e) {
    toast('這裡不允許下載，請改用「複製」。');
    return false;
  }
}
