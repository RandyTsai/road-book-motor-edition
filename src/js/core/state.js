/**
 * Application state.
 *  S   – user settings, persisted in localStorage.
 *  vis – layer visibility toggles, persisted.
 *  rt  – runtime-only values shared between modules (animation targets, open popup…).
 */
import { store } from './store.js';
import { D } from './data.js';

export const S = {
  mode: store.get('mode', 'real'), // 'real' (寫實地形) | 'layer' (分層等高線)
  ex: store.get('ex', 2.5), // vertical exaggeration in realistic mode
  gap: store.get('gap', 0.35), // explode gap between contour slabs (scene units)
  variant: store.get('variant', 'beiyi'), // return route: 'beiyi' (北宜) | 'coast' (濱海＋平溪)
  slow: store.get('slow', false), // conservative timing
  start: store.get('start', null), // departure, minutes after midnight
  stays: store.get('stays', {}), // overridden stop durations { poiName: minutes }
  sunOn: store.get('sunOn', true), // lighting follows the timeline
  pal: store.get('pal', 'sun'), // colour scheme key
  km: 0, // current timeline position along the route
};

export const vis = Object.assign(
  { roads: 1, route: 1, alt: 1, wp: 1, sign: 1, scenic: 1, cafe: 1, store: 1, gas: 1, place: 1, lines: 1, lights: 1, photos: 1, track: 1 },
  store.get('vis', {}),
);

export const rt = {
  lift: store.get('lift3d', true) ? 1 : 0.04, // world.scale.y – 1 = 3D, 0.04 = flat map
  liftT: store.get('lift3d', true) ? 1 : 0.04, // animation target for lift
  popP: null, // POI whose popup is open
};

/** Current route data / helpers. */
export const route = () => D.routes[S.variant];
export const total = () => route().total;
/** Is a POI part of the selected return variant? (v: 'all' | 'coast' | 'beiyi') */
export const inVar = (p) => !p.v || p.v === 'all' || p.v === S.variant;
/** Route km of a POI. The finish (E) is always at the end of whichever variant is shown. */
export const kmOf = (p) => (p.letter === 'E' ? total() : p.km);
