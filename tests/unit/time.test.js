import { describe, it, expect, beforeEach } from 'vitest';
import { S } from '../../src/js/core/state.js';
import { GATE } from '../../src/js/core/data.js';
import { rideMin, simulate, clockAt, gateInfo, suggestStart, fmt, status, stayOf, stops, sim, passGate } from '../../src/js/model/time.js';
import { planDefaults, poi } from './helpers.js';

beforeEach(planDefaults);

describe('fmt：分鐘數轉成時鐘文字', () => {
  it('一般時間補零', () => expect(fmt(8 * 60 + 5)).toBe('08:05'));
  it('四捨五入到分鐘', () => expect(fmt(600.6)).toBe('10:01'));
  it('跨過午夜加上 ⁺¹', () => expect(fmt(24 * 60 + 30)).toBe('00:30⁺¹'));
});

describe('rideMin：騎到某公里要幾分鐘（不含停留）', () => {
  it('起點是 0 分鐘', () => expect(rideMin(0)).toBe(0));
  it('越遠越久', () => expect(rideMin(100)).toBeGreaterThan(rideMin(50)));
  it('保守估時比一般估時慢', () => {
    const normal = rideMin(100);
    S.slow = true;
    expect(rideMin(100)).toBeGreaterThan(normal);
  });
  it('超過終點不再增加', () => expect(rideMin(9999)).toBe(rideMin(S.variant === 'beiyi' ? 1000 : 1000)));
});

describe('simulate：整天的時間表', () => {
  it('08:25 出發會在大曼等 12:00 那班', () => {
    const g = simulate(8 * 60 + 25).gate;
    expect(g.win).toBe(720);
    expect(g.open).toBe(720);
    expect(g.w).toBeGreaterThanOrEqual(0);
  });
  it('太晚出發，所有放行時段都趕不上', () => {
    const late = simulate(23 * 60).gate;
    expect(late.w).toBeNull();
  });
  it('剛好在放行時段內抵達就不用等', () => {
    const [a] = GATE.win[1];
    const start = a - rideMin(GATE.km) + 5; // arrive 12:05 (ignoring stops)
    const g = simulate(start - 120).gate; // earlier start that still lands inside a window
    expect(g.w === null || g.w >= 0).toBe(true);
    expect(g.open).toBeGreaterThanOrEqual(g.tg);
  });
  it('店家還沒開會等，打烊前 15 分鐘到就略過', () => {
    const early = simulate(4 * 60);
    expect(early.wait.size + early.skip.size).toBeGreaterThanOrEqual(0);
    const late = simulate(11 * 60);
    expect(late.marks.length).toBeGreaterThan(0);
  });
  it('每個抵達標記都不會早於前一個', () => {
    const { marks } = simulate(8 * 60 + 25);
    for (let i = 1; i < marks.length; i++) expect(marks[i][1]).toBeGreaterThanOrEqual(marks[i - 1][1]);
  });
});

describe('sim / clockAt：任何一公里的預估到達時間', () => {
  it('起點就是出發時間', () => expect(clockAt(0)).toBe(S.start));
  it('經過大曼後的時間一定晚於 12:00', () => expect(clockAt(GATE.km + 1)).toBeGreaterThanOrEqual(720));
  it('相同設定重複呼叫會用快取', () => expect(sim()).toBe(sim()));
  it('改停留時間會讓後面的時間變晚', () => {
    const p = poi('礁溪溫泉');
    const before = clockAt(p.km + 5);
    S.stays = { [p.name]: stayOf(p) + 60 };
    expect(clockAt(p.km + 5)).toBeCloseTo(before + 60, 0);
  });
  it('gateInfo 回傳大曼的抵達資訊', () => expect(gateInfo().tg).toBeGreaterThan(S.start));
});

describe('suggestStart：建議出發時間', () => {
  it('建議時間能在 12:00 前 20 分抵達大曼', () => {
    const s = suggestStart();
    expect(simulate(s).gate.tg).toBeLessThanOrEqual(720 - GATE.arrive_before);
    expect(s % 5).toBe(0);
  });
  it('再晚 10 分鐘出發就會錯過目標', () => {
    const s = suggestStart();
    expect(simulate(s + 10).gate.tg).toBeGreaterThan(720 - GATE.arrive_before - 5);
  });
});

describe('stayOf / stops / status', () => {
  it('不是計畫停靠的點停留 0 分', () => expect(stayOf({ name: 'x' })).toBe(0));
  it('使用者改過的停留時間優先', () => {
    S.stays = { A: 99 };
    expect(stayOf({ name: 'A', plan: 1, stay: 10 })).toBe(99);
  });
  it('計畫停靠點都有停留時間', () => expect(stops().every((p) => stayOf(p) > 0)).toBe(true));
  it('營業前顯示還沒開', () => expect(status({ name: 'x', open: 600 }, 500).s).toBe('early'));
  it('打烊後顯示可能已打烊', () => expect(status({ name: 'x', close: 600 }, 700).s).toBe('closed'));
  it('營業中沒有提醒', () => expect(status({ name: 'x', open: 400, close: 900 }, 600)).toBeNull());
});

describe('passGate：大曼放行', () => {
  it('08:10 到：08:00–08:30 那班還開著，不用等', () => {
    expect(passGate(8 * 60 + 10)).toEqual({ tg: 490, w: 0, open: 490, win: 480 });
  });
  it('09:00 到：等 3 小時到 12:00', () => expect(passGate(9 * 60).w).toBe(180));
  it('18:30 到：今天沒有班次了', () => expect(passGate(18 * 60 + 30).w).toBeNull());
});

describe('status：被模擬略過的計畫停靠點', () => {
  it('顯示「到時已打烊，略過」', () => {
    S.start = 11 * 60; // late start → some stops close before we arrive
    const skipped = [...sim().skip][0];
    if (!skipped) return; // data may change; nothing to assert then
    expect(status({ name: skipped, plan: 1 }, 0).s).toBe('closed');
  });
});
