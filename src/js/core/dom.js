/**
 * Small DOM helpers shared by every UI module.
 */

/** Shorthand for document.getElementById. */
export const $ = (id) => document.getElementById(id);

/**
 * Escape text before it is joined into an HTML string.
 * Every value that comes from data (POI names, notes, user-entered links) must pass through this.
 */
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Only https:// links are ever rendered as clickable anchors. */
export const isSafeUrl = (u) => /^https:\/\/[^\s]+$/i.test(String(u || '').trim());

/** Show a short message at the bottom of the screen for ~4 s. */
export function toast(msg) {
  const n = $('toast');
  n.textContent = msg;
  n.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => n.classList.remove('on'), 4200);
}
