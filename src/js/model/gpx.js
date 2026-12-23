/**
 * GPX export of the selected variant: the track plus the important stops as waypoints.
 */
import { POIS } from '../core/data.js';
import { S, inVar } from '../core/state.js';
import { ROUTE_PTS } from '../core/data.js';
import { E, samp } from '../core/geo.js';
import { esc } from '../core/dom.js';
import { CAT_NAME } from '../core/categories.js';

export function buildGpx() {
  const v = S.variant;
  const pts = ROUTE_PTS[v];
  const name = v === 'beiyi' ? '北橫・礁溪・北宜回程' : '北橫・礁溪・濱海平溪環線';
  const wps = POIS.filter((p) => inVar(p) && (p.cat === 'wp' || p.pri > 1 || p.plan || p.rec));
  const wpt = (p) =>
    `<wpt lat="${p.lat}" lon="${p.lon}"><name>${esc((p.letter ? p.letter + ' ' : '') + p.name)}</name>` +
    `<desc>${esc((p.note || '') + (p.hours ? ' 營業：' + p.hours : ''))}</desc><type>${esc(CAT_NAME[p.cat])}</type></wpt>`;
  const trkpt = (p) => `<trkpt lat="${p.lat}" lon="${p.lon}"><ele>${Math.round(Math.max(0, samp(E, p.lon, p.lat)))}</ele></trkpt>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="moto0102" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${esc(name)}</name><time>2027-01-02T00:00:00+08:00</time></metadata>`,
    ...wps.map(wpt),
    `<trk><name>${esc(name)}</name><trkseg>`,
    ...pts.map(trkpt),
    '</trkseg></trk>',
    '</gpx>',
    '',
  ].join('\n');
}
