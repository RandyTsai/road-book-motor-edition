import { describe, it, expect, beforeEach } from 'vitest';
import { parseGpx, summarize, compareWithPlan, positionAt, offRouteShare, todOf, findVisit } from '../../src/js/model/track.js';
import { planDefaults, fixture } from './helpers.js';

beforeEach(() => {
  planDefaults();
  process.env.TZ = 'Asia/Taipei';
});

const gpx = (pts) =>
  `<gpx><trk><name>t</name><trkseg>${pts
    .map(([lat, lon, t, ele]) => `<trkpt lat="${lat}" lon="${lon}">${ele != null ? `<ele>${ele}</ele>` : ''}${t ? `<time>${t}</time>` : ''}</trkpt>`)
    .join('')}</trkseg></trk></gpx>`;

describe('parseGpx：讀 GPX 檔', () => {
  it('讀出名稱、點與累積距離', () => {
    const t = parseGpx(gpx([[25, 121.5, '2027-01-02T00:00:00Z', 10], [25.01, 121.5, '2027-01-02T00:01:00Z', 20]]));
    expect(t.name).toBe('t');
    expect(t.pts).toHaveLength(2);
    expect(t.pts[1].km).toBeCloseTo(1.11, 1);
    expect(t.pts[1].ele).toBe(20);
  });
  it('也接受 rtept 和自我結束的標籤', () => {
    const t = parseGpx('<gpx><rte><rtept lat="25" lon="121"/><rtept lat="25.1" lon="121"/></rte></gpx>');
    expect(t.pts).toHaveLength(2);
    expect(t.pts[0].t).toBeNull();
  });
  it('沒有點就丟出錯誤', () => expect(() => parseGpx('<gpx></gpx>')).toThrow('no points'));
  it('略過壞掉的座標', () => {
    const t = parseGpx('<gpx><trkpt lat="x" lon="1"></trkpt><trkpt lat="25" lon="121"></trkpt><trkpt lat="25.1" lon="121"></trkpt></gpx>');
    expect(t.pts).toHaveLength(2);
  });
  it('太密的點會抽稀，但停留超過 30 秒會保留，終點一定保留', () => {
    const pts = [];
    for (let s = 0; s < 120; s += 5) pts.push([25, 121.5, `2027-01-02T00:00:${String(s % 60).padStart(2, '0')}Z`.replace(':00:', `:0${Math.floor(s / 60)}:`)]);
    const t = parseGpx(gpx(pts));
    expect(t.pts.length).toBeGreaterThan(2);
    expect(t.pts.length).toBeLessThan(pts.length);
  });
  it('真實大小的模擬騎乘檔可以讀', () => {
    const t = parseGpx(fixture('ride_beiyi.gpx').toString());
    expect(t.pts.length).toBeGreaterThan(1000);
    expect(t.pts[t.pts.length - 1].km).toBeGreaterThan(200);
  });
});

describe('summarize：總計', () => {
  const t = parseGpx(fixture('ride_beiyi.gpx').toString());
  it('有里程、出發、結束與移動時間', () => {
    const s = summarize(t);
    expect(s.km).toBeGreaterThan(200);
    expect(s.timed).toBe(true);
    expect(s.end).toBeGreaterThan(s.start);
    expect(s.moving).toBeGreaterThan(60);
    expect(s.moving).toBeLessThan((s.end - s.start) / 60000); // stops are excluded
  });
  it('沒有時間的軌跡標記為 timed=false', () => {
    expect(summarize(parseGpx(gpx([[25, 121, null, 1], [25.1, 121, null, 5]]))).timed).toBe(false);
  });
  it('只累加上坡', () => {
    expect(summarize(parseGpx(gpx([[25, 121, null, 10], [25.1, 121, null, 50], [25.2, 121, null, 20]]))).up).toBe(40);
  });
});

describe('compareWithPlan：逐站比對', () => {
  const t = parseGpx(fixture('ride_beiyi.gpx').toString());
  const rows = compareWithPlan(t);
  const row = (name) => rows.find((r) => r.p.name.startsWith(name) || r.p.short === name);
  it('依路線順序列出停靠點', () => {
    for (let i = 1; i < rows.length; i++) expect(rows[i].p.km).toBeGreaterThanOrEqual(rows[i - 1].p.km);
  });
  it('離馬路較遠的礁溪溫泉也找得到，且停留約 110 分', () => {
    const r = row('礁溪溫泉');
    expect(r.arrive).not.toBeNull();
    expect(r.leave - r.arrive).toBeGreaterThan(100);
  });
  it('777 的停留不會被短暫離開拆成兩段', () => {
    const r = row('北橫 777');
    expect(r.leave - r.arrive).toBeGreaterThanOrEqual(12);
  });
  it('沒有時間的軌跡，所有站都是 null', () => {
    const r = compareWithPlan(parseGpx(gpx([[25, 121], [25.1, 121]])));
    expect(r.every((x) => x.arrive === null)).toBe(true);
  });
});

describe('positionAt / offRouteShare / todOf', () => {
  const t = parseGpx(fixture('ride_beiyi.gpx').toString());
  it('拍攝時間 10 分鐘內找得到位置', () => {
    const p = positionAt(t, '2027-01-02T14:12:00');
    expect(p.lat).toBeGreaterThan(24);
  });
  it('時間差太多就找不到', () => expect(positionAt(t, '2027-01-03T14:12:00')).toBeNull());
  it('沒有軌跡或時間就是 null', () => {
    expect(positionAt(null, '2027-01-02T14:12:00')).toBeNull();
    expect(positionAt(t, 'bad')).toBeNull();
  });
  it('路線上的軌跡幾乎不偏離', () => expect(offRouteShare(t)).toBeLessThan(0.05));
  it('高雄的軌跡完全偏離', () => {
    expect(offRouteShare(parseGpx(gpx([[22.6, 120.3], [22.7, 120.3]])))).toBe(1);
  });
  it('todOf 回傳當地時間的分鐘數', () => expect(todOf(Date.parse('2027-01-02T04:30:00Z'))).toBe(12 * 60 + 30));
});

describe('findVisit：一次停留', () => {
  const P = [
    { lat: 25, lon: 121, km: 0, t: 1 },
    { lat: 25.001, lon: 121, km: 0.1, t: 2 },
    { lat: 25.02, lon: 121, km: 2, t: 3 }, // left the stop
  ];
  it('找到抵達與離開的索引', () => expect(findVisit(P, { lat: 25, lon: 121 }, 0.4, 0)).toEqual({ i: 0, j: 1 }));
  it('從 lo 之後才開始找', () => expect(findVisit(P, { lat: 25, lon: 121 }, 0.4, 2)).toBeNull());
  it('沒有時間的點不算抵達', () => expect(findVisit([{ lat: 25, lon: 121, km: 0, t: null }], { lat: 25, lon: 121 }, 0.4, 0)).toBeNull());
});

describe('positionAt：軌跡沒有時間', () => {
  it('回傳 null', () => expect(positionAt({ pts: [{ lat: 25, lon: 121, t: null }] }, '2027-01-02T10:00:00')).toBeNull());
});
