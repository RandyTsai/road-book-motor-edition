/**
 * Wiring for every control that changes settings: layer panel (mode, sliders, toggles, palette,
 * view buttons), 2D/3D button, side-panel collapse, return-variant switch, departure slider.
 */
import { $ } from '../core/dom.js';
import { S, vis } from '../core/state.js';
import { store } from '../core/store.js';
import { SMIN, SMAX, suggestStart } from '../model/time.js';
import { realMat, setRealHeights } from '../scene/terrainReal.js';
import { setLayerHeights } from '../scene/terrainLayered.js';
import { placeLights } from '../scene/nightLights.js';
import { updateRouteVisibility } from '../scene/routes.js';
import { updateTrackVisibility } from '../scene/track.js';
import { applySun } from '../scene/daylight.js';
import { PALETTES } from '../scene/palettes.js';
import { applyPalette } from '../scene/theme.js';
import { resize } from '../scene/renderer.js';
import { view, set3D, is3D } from '../scene/camera.js';
import { drawProfile } from './profile.js';
import { refreshAll, rebuildRoutes, applyMode, changeVariant, renderStats } from './refresh.js';
import { clockAt } from '../model/time.js';

/** Coalesce slider input into one rebuild per frame. */
let pending = 0;
const nextFrame = (fn) => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(fn);
};

export function initControls() {
  /* layer toggles */
  document.querySelectorAll('#layers input[data-l]').forEach((inp) => {
    inp.checked = !!vis[inp.dataset.l];
    inp.addEventListener('change', () => {
      vis[inp.dataset.l] = inp.checked ? 1 : 0;
      store.set('vis', vis);
      if (inp.dataset.l === 'roads') rebuildRoutes();
      updateRouteVisibility();
      updateTrackVisibility();
      realMat.uniforms.lines.value = vis.lines;
      drawProfile();
      applySun(clockAt(S.km));
    });
  });

  /* terrain mode */
  document.querySelectorAll('input[name=mode]').forEach((r) =>
    r.addEventListener('change', () => {
      S.mode = r.value;
      applyMode();
      if (S.mode === 'layer' && is3D()) view('mtn');
    }),
  );

  /* vertical exaggeration (realistic) */
  const ex = $('ex');
  ex.value = S.ex;
  $('exv').textContent = '×' + S.ex.toFixed(1);
  ex.addEventListener('input', () => {
    S.ex = +ex.value;
    $('exv').textContent = '×' + S.ex.toFixed(1);
    store.set('ex', S.ex);
    nextFrame(() => {
      setRealHeights();
      rebuildRoutes();
      placeLights();
    });
  });

  /* explode gap (layered) */
  const gap = $('gap');
  const gapLabel = () => ($('gapv').textContent = Math.round((S.gap / 2) * 100) + '%');
  gap.value = S.gap;
  gapLabel();
  gap.addEventListener('input', () => {
    S.gap = +gap.value;
    gapLabel();
    store.set('gap', S.gap);
    nextFrame(() => {
      setLayerHeights();
      rebuildRoutes();
      placeLights();
    });
  });

  /* lighting follows time */
  $('sunon').checked = S.sunOn;
  $('sunon').addEventListener('change', (e) => {
    S.sunOn = e.target.checked;
    store.set('sunOn', S.sunOn);
    applySun(clockAt(S.km));
  });

  /* colour schemes */
  $('pal').innerHTML = Object.entries(PALETTES)
    .map(
      ([k, p]) =>
        `<button type="button" data-p="${k}" title="${p.name}" aria-pressed="false"><i style="background:conic-gradient(${p.sw[0]} 0 50%,${p.sw[1]} 0 75%,${p.sw[2]} 0)"></i><span>${p.name}</span></button>`,
    )
    .join('');
  $('pal').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    S.pal = b.dataset.p;
    applyPalette();
  });

  /* view presets & 2D/3D */
  $('views').addEventListener('click', (e) => {
    const v = e.target.dataset.v;
    if (!v) return;
    if (!is3D()) set3D(true, true);
    view(v);
  });
  $('tdbtn').addEventListener('click', () => set3D(!is3D()));
  if (innerWidth < 900) $('layers').open = false;

  /* side panel collapse */
  $('sidebtn').addEventListener('click', () => setSide(document.body.classList.contains('sideclosed')));
  if (store.get('side', true) === false) setSide(false);

  /* return variant */
  document.querySelectorAll('input[name=var]').forEach((r) => {
    r.checked = r.value === S.variant;
    r.addEventListener('change', () => {
      S.variant = r.value;
      store.set('variant', S.variant);
      changeVariant();
    });
  });

  /* departure time */
  const dep = $('dep');
  Object.assign(dep, { min: SMIN, max: SMAX, step: 5 });
  dep.addEventListener('input', () => {
    S.start = +dep.value;
    refreshAll();
  });
  $('sugt').addEventListener('click', () => {
    S.start = suggestStart();
    refreshAll();
  });
  $('slow').checked = S.slow;
  $('slow').addEventListener('change', (e) => {
    S.slow = e.target.checked;
    store.set('slow', S.slow);
    renderStats();
    refreshAll();
  });
}

export function setSide(open) {
  document.body.classList.toggle('sideclosed', !open);
  const b = $('sidebtn');
  b.textContent = open ? '›' : '‹';
  b.title = open ? '收合右側欄' : '展開右側欄';
  b.setAttribute('aria-expanded', open);
  store.set('side', open);
  resize();
  if (open) drawProfile();
}
