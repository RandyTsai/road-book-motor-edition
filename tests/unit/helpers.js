// Shared test helpers.
import { readFileSync } from 'node:fs';
import { S } from '../../src/js/core/state.js';
import { POIS } from '../../src/js/core/data.js';

export const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url));

/** Reset settings to the plan everyone sees on first visit: 北宜 return, 08:25 start. */
export function planDefaults() {
  Object.assign(S, { variant: 'beiyi', slow: false, start: 8 * 60 + 25, stays: {} });
}

/** Find a stop by the start of its name, e.g. poi('礁溪溫泉'). */
export const poi = (prefix) => {
  const p = POIS.find((x) => x.name.startsWith(prefix) || x.short === prefix);
  if (!p) throw new Error('no POI ' + prefix);
  return p;
};
