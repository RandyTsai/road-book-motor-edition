/**
 * Entry point. Bundled by esbuild (scripts/build_html.py) into one self-contained index.html.
 *
 * Boot order matters only in that scene modules must exist before UI modules render;
 * ES module imports take care of that.
 */
import { S, rt } from './core/state.js';
import { $ } from './core/dom.js';
import { renderer, scene, cam, resize } from './scene/renderer.js';
import './scene/plate.js';
import { applyPalette } from './scene/theme.js';
import { placeAt, set3D, animateCamera, animateLift } from './scene/camera.js';
import { animateHover } from './scene/hover.js';
import { touring, stepTour, tourFrame, configureTour } from './scene/tour.js';
import { saveFile } from './services/downloads.js';
import { U } from './scene/renderer.js';
import { suggestStart } from './model/time.js';
import { renderOverlay, refreshCounts, refreshBadges, syncPhotoMarkers } from './ui/pins.js';
import './ui/album.js';
import { placeMe } from './ui/locate.js';
import { initControls } from './ui/controls.js';
import { initExportCard } from './ui/exportCard.js';
import { refreshAll, applyMode, renderStats } from './ui/refresh.js';
import { setScrub } from './ui/profile.js';
import { initNotes, onNotesChange } from './services/notes.js';
import { initPhotos, onPhotosChange } from './services/photos.js';
import { initTracks } from './services/tracks.js';

/* ---- one-time setup ---- */
if (/video/.test(location.search)) document.body.classList.add('video'); // ?video = recording layout
if (S.start == null) S.start = suggestStart();

initControls();
initExportCard();
applyPalette();
applyMode();
refreshCounts();
renderStats();
resize();
placeAt('all');
refreshAll();
setScrub(0);
set3D(rt.liftT > 0.5, true);

onNotesChange(refreshBadges);
refreshBadges();
initNotes();

onPhotosChange(() => {
  refreshBadges();
  syncPhotoMarkers();
});
initPhotos();
initTracks();

/* dark theme follows the viewer (claude.ai sets data-theme; otherwise the OS) */
const mq = matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => {
  const t = document.documentElement.dataset.theme;
  U.dark.value = t === 'dark' || (!t && mq.matches) ? 1 : 0;
};
mq.addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
applyTheme();

/* ---- render loop ---- */
function renderFrame() {
  renderer.render(scene, cam);
  renderOverlay();
  placeMe();
}
function frame(now) {
  requestAnimationFrame(frame);
  if (touring()) stepTour(now);
  else animateCamera(now);
  animateLift();
  animateHover();
  renderFrame();
}
$('load')?.remove();
requestAnimationFrame(frame);

/* hooks for scripts/render_video.py and tests */
// The scene layer gets UI/service callbacks injected here (keeps dependency direction one-way).
configureTour({ onKm: setScrub, save: saveFile });

window.__tour = (f) => {
  tourFrame(f);
  renderFrame();
};
window.__ready = true;
