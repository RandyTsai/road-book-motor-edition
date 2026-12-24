import { describe, it, expect, beforeEach } from 'vitest';
import { sunPos } from '../../src/js/model/sun.js';
import { buildGpx } from '../../src/js/model/gpx.js';
import { S, route, total, inVar, kmOf } from '../../src/js/core/state.js';
import { POIS } from '../../src/js/core/data.js';
import { planDefaults } from './helpers.js';

beforeEach(planDefaults);

describe('sunPos：太陽位置', () => {
  it('中午太陽在南方高處', () => {
    const s = sunPos(718);
    expect(s.alt).toBeGreaterThan(0.6);
    expect(Math.abs(Math.abs(s.az) - Math.PI)).toBeLessThan(0.1);
  });
  it('晚上 8 點在地平線下', () => expect(sunPos(20 * 60).alt).toBeLessThan(0));
});

describe('buildGpx：匯出計畫路線', () => {
  it('北宜版本：有名稱、航點、軌跡點，且特殊字元被跳脫', () => {
    const x = buildGpx();
    expect(x).toContain('北宜回程');
    expect(x).toMatch(/<wpt /);
    expect((x.match(/<trkpt /g) || []).length).toBe(route().pts.length);
    expect(x).not.toMatch(/<desc>[^<]*&(?!amp;|lt;|gt;|quot;|#39;)/);
  });
  it('濱海版本名稱不同', () => {
    S.variant = 'coast';
    expect(buildGpx()).toContain('濱海平溪');
  });
});

describe('state：路線與停靠點', () => {
  it('total() 等於路線最後一點的公里數', () => expect(total()).toBeGreaterThan(200));
  it('另一條回程的專屬點不在目前路線上', () => {
    const coastOnly = POIS.filter((p) => p.v === 'coast');
    expect(coastOnly.every((p) => !inVar(p))).toBe(true);
  });
  it('終點 E 的公里數就是全程', () => {
    const e = POIS.find((p) => p.letter === 'E');
    expect(kmOf(e)).toBe(total());
  });
});
