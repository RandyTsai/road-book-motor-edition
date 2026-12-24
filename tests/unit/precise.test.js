// Exact-value tests for the three most-changed modules (time model, GPX comparison, photo placement).
// Written to kill mutants that survived `mutator`: each test pins a precise number or a boundary,
// so a flipped operator (> vs >=, + vs -) or a changed constant makes it fail.
import { describe, it, expect, beforeEach } from 'vitest';
import { S, route, kmOf } from '../../src/js/core/state.js';
import { POIS, GATE, ROUTE_PTS } from '../../src/js/core/data.js';
import { rideMin, simulate, sim, clockAt, passGate, visitStop, stayOf, stops, status } from '../../src/js/model/time.js';
import { summarize, parseGpx, findVisit, compareWithPlan, positionAt, offRouteShare, todOf, visitRadius } from '../../src/js/model/track.js';
import { distKm, pointAtKm, placePhoto } from '../../src/js/model/photoPlace.js';
import { planDefaults, poi } from './helpers.js';

beforeEach(() => {
  planDefaults();
  process.env.TZ = 'Asia/Taipei';
});

/* --------------------------------------------------------------------------------- time model */

describe('時間模擬：精確值', () => {
  const leg0 = () => route().legs[0];

  it('保守估時＝路線引擎的原始分鐘數：第一段終點、第一段中點', () => {
    S.slow = true;
    expect(rideMin(leg0().km)).toBe(leg0().min);
    expect(rideMin(leg0().km / 2)).toBeCloseTo(leg0().min / 2, 9);
    const [l0, l1] = route().legs;
    expect(rideMin(l0.km + l1.km / 2)).toBeCloseTo(l0.min + l1.min / 2, 9); // halfway through the 2nd leg
  });
  it('一般估時＝原始分鐘 × 405 ÷ 濱海路線總分鐘', () => {
    const total = window.__DATA__.routes.coast.legs.reduce((s, l) => s + l.min, 0);
    expect(rideMin(leg0().km)).toBeCloseTo((leg0().min * 405) / total, 9);
  });
  it('計畫停靠但沒填停留時間的點，停留 0 分', () => expect(stayOf({ name: 'x', plan: 1 })).toBe(0));
  it('停留改成 0 分的點不算停靠；改成 1 分又算', () => {
    const p = stops()[0];
    S.stays = { [p.name]: 0 };
    expect(stops()).not.toContain(p);
    S.stays = { [p.name]: 1 };
    expect(stops()).toContain(p);
  });
  it('停靠點都在目前路線上、而且是計畫停靠', () => expect(stops().every((p) => p.plan && kmOf(p) <= route().total + 1)).toBe(true));
  it('剛好在放行時段結束時（08:30）抵達，還趕得上這班', () => expect(passGate(510)).toEqual({ tg: 510, w: 0, open: 510, win: 480 }));

  describe('visitStop：抵達一個停靠點', () => {
    const shop = { name: 's', plan: 1, stay: 30, open: 500, close: 600 };
    const res = () => ({ skip: new Set(), wait: new Map() });
    it('打烊前剛好 15 分鐘到：還會停', () => expect(visitStop(shop, 585, res())).toBe(615));
    it('打烊前 14 分鐘到：略過', () => {
      const r = res();
      expect(visitStop(shop, 586, r)).toBeNull();
      expect(r.skip.has('s')).toBe(true);
    });
    it('打烊時間到：略過', () => expect(visitStop(shop, 600, res())).toBeNull());
    it('沒有打烊時間：很晚到也會停', () => expect(visitStop({ name: 'n', plan: 1, stay: 30 }, 1400, res())).toBe(1430));
    it('開門前 10 分到：等 10 分，開門後再停 30 分', () => {
      const r = res();
      expect(visitStop(shop, 490, r)).toBe(530);
      expect(r.wait.get('s')).toBe(10);
    });
    it('剛好開門時到：不用等', () => {
      const r = res();
      expect(visitStop(shop, 500, r)).toBe(530);
      expect(r.wait.has('s')).toBe(false);
    });
  });

  it('第一個抵達時間＝出發時間＋騎到那裡的分鐘數', () => {
    const [k, t] = simulate(480).marks[0];
    expect(t).toBeCloseTo(480 + rideMin(k), 9);
  });
  it('趕不上大曼最後一班：當作隔 10 小時才通過', () => {
    const m = simulate(23 * 60).marks.filter(([k]) => k === GATE.km);
    expect(m[1][1] - m[0][1]).toBeCloseTo(600, 9);
  });
  it('出發時間、回程、保守估時、停留時間任何一個改了，模擬都會重算', () => {
    const base = sim(480).marks.at(-1)[1];
    expect(sim(540).marks.at(-1)[1]).not.toBe(base);
    S.slow = true;
    expect(sim(480).marks.at(-1)[1]).not.toBe(base);
    S.slow = false;
    S.variant = 'coast';
    expect(sim(480).marks.at(-1)[1]).not.toBe(base);
    S.variant = 'beiyi';
    S.stays = { [stops()[0].name]: 200 };
    expect(sim(480).marks.at(-1)[1]).not.toBe(base);
  });
  it('停靠點本身的時間是「抵達」時間，不含停留', () => {
    const p = poi('礁溪溫泉');
    const arrive = sim().marks.find(([k, , kind]) => k === kmOf(p) && kind === 'a')[1];
    expect(clockAt(kmOf(p))).toBeCloseTo(arrive, 9);
  });
  it('計畫停靠點在營業時間內：沒有提醒', () => {
    const p = stops().find((s) => !sim().skip.has(s.name));
    expect(status(p, (p.open ?? 0) + 1)).toBeNull();
  });
  it('剛好開門、剛好打烊的那一分鐘：沒有提醒', () => {
    expect(status({ name: 'x', open: 600, close: 900 }, 600)).toBeNull();
    expect(status({ name: 'x', open: 600, close: 900 }, 900)).toBeNull();
  });
});

/* ------------------------------------------------------------------------------ GPX comparison */

const T0 = Date.parse('2027-01-02T00:00:00Z'); // real GPX times are epoch ms, never 0
const at = (p, iso, km, ele = null) => ({ lat: p.lat, lon: p.lon, t: Date.parse(iso), km, ele });

describe('GPX：精確值', () => {
  it('todOf 含秒數：12:30:30 → 750.5 分', () => expect(todOf(Date.parse('2027-01-02T04:30:30Z'))).toBe(750.5));
  it('經度壞掉的點會略過', () => {
    const t = parseGpx('<gpx><trkpt lat="24" lon="x"></trkpt><trkpt lat="25" lon="121"></trkpt><trkpt lat="25.1" lon="121"></trkpt></gpx>');
    expect(t.pts.map((p) => p.lat)).toEqual([25, 25.1]);
  });
  it('原地停留：剛好 30 秒的點保留，之後 10 秒內的點省略，最後一點一定保留', () => {
    const x = (s) => `<trkpt lat="25" lon="121"><time>2027-01-02T00:00:${String(s).padStart(2, '0')}Z</time></trkpt>`;
    const t = parseGpx(`<gpx>${[0, 30, 40, 45].map(x).join('')}</gpx>`);
    expect(t.pts.map((p) => (p.t - t.pts[0].t) / 1000)).toEqual([0, 30, 45]);
  });
  it('只有兩點、第二點很近：最後一點仍保留', () => {
    const t = parseGpx('<gpx><trkpt lat="25" lon="121"></trkpt><trkpt lat="25.00001" lon="121"></trkpt></gpx>');
    expect(t.pts).toHaveLength(2);
  });
  it('移動時間：1 分鐘騎 1 km 算移動，原地 10 分鐘不算', () => {
    const s = summarize({
      pts: [
        { t: T0, km: 0, ele: 100 },
        { t: T0 + 60000, km: 1, ele: 100 },
        { t: T0 + 660000, km: 1, ele: 90 },
      ],
    });
    expect(s.moving).toBeCloseTo(1, 9);
    expect(s.up).toBe(0);
    expect(s.start).toBe(T0);
    expect(s.end).toBe(T0 + 660000);
  });
  it('沒有時間的段落不算移動，沒有海拔的段落不算爬升', () => {
    const s = summarize({
      pts: [
        { t: null, km: 0, ele: null },
        { t: T0 + 60000, km: 1, ele: 50 },
        { t: null, km: 2 },
      ],
    });
    expect(s.moving).toBe(0);
    expect(s.up).toBe(0);
  });
  it('有出發時間但沒有結束時間 → 視為沒有時間資料', () => {
    expect(summarize({ pts: [{ t: T0, km: 0 }, { t: null, km: 1 }] }).timed).toBe(false);
  });
  it('時間倒退或相同的兩點不算移動', () => {
    expect(summarize({ pts: [{ t: T0 + 60000, km: 0 }, { t: T0, km: 1 }] }).moving).toBe(0);
    expect(summarize({ pts: [{ t: T0, km: 0 }, { t: T0, km: 1 }] }).moving).toBe(0);
  });
  it('暫時離開停靠點又在 1 km 內回來，算同一次停留', () => {
    const s = { lat: 25, lon: 121 };
    const P = [
      { lat: 25, lon: 121, km: 0, t: 1 },
      { lat: 25.0045, lon: 121, km: 0.5, t: 2 },
      { lat: 25, lon: 121, km: 1.0, t: 3 },
    ];
    expect(findVisit(P, s, 0.4, 0)).toEqual({ i: 0, j: 2 });
  });
  it('停靠點範圍：400 m ＋ 離馬路的距離', () => {
    expect(visitRadius({})).toBe(0.4);
    expect(visitRadius({ off: 200 })).toBeCloseTo(0.6, 9);
  });

  describe('compareWithPlan：邊界情況', () => {
    const start = POIS.find((p) => p.letter && kmOf(p) === 0) || POIS.find((p) => p.cat === 'wp');
    const finish = POIS.find((p) => p.letter === 'E');
    const far = { lat: 24.0, lon: 120.5 };
    it('只比對路標（A–E）和有停留時間的點；停留改成 0 的點就不比對', () => {
      const t = { pts: [at(start, '2027-01-02T08:25:00', 0), at(far, '2027-01-02T09:00:00', 50)] };
      const names = compareWithPlan(t).map((r) => r.p.name);
      expect(compareWithPlan(t).every((r) => r.p.cat === 'wp' || stayOf(r.p) > 0)).toBe(true);
      const planned = stops().find((p) => p.cat !== 'wp');
      expect(names).toContain(planned.name);
      S.stays = { [planned.name]: 0 };
      expect(compareWithPlan(t).map((r) => r.p.name)).not.toContain(planned.name);
      S.stays = { [planned.name]: 1 };
      expect(compareWithPlan(t).map((r) => r.p.name)).toContain(planned.name);
    });
    it('軌跡的第一個點就在起點：出發時間取第一個點', () => {
      const t = { pts: [at(start, '2027-01-02T08:25:00', 0), at(far, '2027-01-02T09:00:00', 50)] };
      expect(compareWithPlan(t)[0].arrive).toBe(8 * 60 + 25);
    });
    it('從終點出發又回到終點：終點時間取後半段那一次', () => {
      const t = {
        pts: [at(finish, '2027-01-02T08:00:00', 0), at(far, '2027-01-02T12:00:00', 100), at(finish, '2027-01-02T19:00:00', 200)],
      };
      expect(compareWithPlan(t).at(-1).arrive).toBe(19 * 60);
    });
  });

  it('照片時間剛好在兩個軌跡點正中間（各差 10 分鐘）：取前一個點', () => {
    const t = { pts: [at({ lat: 25, lon: 121 }, '2027-01-02T10:00:00', 0), at({ lat: 24, lon: 121 }, '2027-01-02T10:20:00', 1)] };
    expect(positionAt(t, '2027-01-02T10:10:00')).toEqual({ lat: 25, lon: 121 });
  });
  it('只有第一點在路線上、其餘都偏離：偏離比例接近 100%', () => {
    const p0 = ROUTE_PTS.beiyi[0];
    const pts = [{ lat: p0.lat, lon: p0.lon }, ...Array.from({ length: 399 }, () => ({ lat: 22.6, lon: 120.3 }))];
    expect(offRouteShare({ pts })).toBeGreaterThan(0.9);
  });
});

/* ---------------------------------------------------------------------------- photo placement */

describe('照片歸位：精確值', () => {
  it('緯度 1 度 ＝ 111.19 km', () => expect(distKm({ lat: 0, lon: 0 }, { lat: 1, lon: 0 })).toBeCloseTo(111.1949, 3));
  it('北緯 60 度的經度 1 度 ＝ 55.60 km', () => expect(distKm({ lat: 60, lon: 0 }, { lat: 60, lon: 1 })).toBeCloseTo(55.5969, 3));
  it('pointAtKm：0 km 是第一點；剛好在兩點正中間取前一點', () => {
    const P = ROUTE_PTS.beiyi;
    expect(pointAtKm(0)).toBe(P[0]);
    expect(pointAtKm(P[10].km)).toBe(P[10]);
    const mid = (P[10].km + P[11].km) / 2;
    if (Math.abs(P[10].km - mid) === Math.abs(P[11].km - mid)) expect(pointAtKm(mid)).toBe(P[10]);
  });
  it('剛好出發時間拍的照片：在 0 km', () => expect(placePhoto({ time: '2027-01-02T08:25:00' }).km).toBe(0));
  it('出發前剛好 90 分鐘拍的照片：還算在行程內（起點）', () => {
    const r = placePhoto({ time: '2027-01-02T06:55:00' });
    expect(r.how).toBe('time');
    expect(r.km).toBe(0);
  });
  it('只有緯度沒有經度：改用拍攝時間', () => expect(placePhoto({ lat: 24.6, time: '2027-01-02T14:12:00' }).how).toBe('time'));
});
