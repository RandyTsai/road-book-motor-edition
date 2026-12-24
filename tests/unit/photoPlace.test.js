import { describe, it, expect, beforeEach } from 'vitest';
import { placePhoto, distKm, nearestOnRoute, minutesOf } from '../../src/js/model/photoPlace.js';
import { parseGpx } from '../../src/js/model/track.js';
import { planDefaults, fixture } from './helpers.js';

beforeEach(planDefaults);
const SIGN_777 = { lat: 24.6114682, lon: 121.4874118 };

describe('distKm / nearestOnRoute / minutesOf', () => {
  it('台北到宜蘭直線約 40 多公里', () => expect(distKm({ lat: 25.05, lon: 121.52 }, { lat: 24.75, lon: 121.75 })).toBeGreaterThan(35));
  it('同一點距離 0', () => expect(distKm(SIGN_777, SIGN_777)).toBe(0));
  it('777 路標就在路線上', () => expect(nearestOnRoute(SIGN_777).d).toBeLessThan(0.3));
  it('讀出時分', () => expect(minutesOf('2027-01-02T14:12:00')).toBe(852));
  it('格式不對回傳 null', () => expect(minutesOf('nope')).toBeNull());
});

describe('placePhoto：照片自動歸位', () => {
  it('有 GPS：放到最近的停靠點', () => {
    const r = placePhoto(SIGN_777);
    expect(r.how).toBe('gps');
    expect(r.poi).toMatch(/777/);
  });
  it('有 GPS 但離所有點都超過 2 km、仍在路線 3 km 內：沿路線找最近的點', () => {
    const r = placePhoto({ lat: 24.70, lon: 121.43 });
    expect(r.how).toBe('gps');
  });
  it('有 GPS 但離路線很遠（高雄）：未歸位', () => {
    const r = placePhoto({ lat: 22.62, lon: 120.3 });
    expect(r.poi).toBeNull();
    expect(r.how).toBe('gps');
  });
  it('只有時間：用時間表推算', () => {
    const r = placePhoto({ time: '2027-01-02T14:12:00' });
    expect(r.how).toBe('time');
    expect(r.poi).toMatch(/礁溪/);
  });
  it('時間在行程外（凌晨）：未歸位', () => expect(placePhoto({ time: '2027-01-02T02:00:00' }).how).toBe('none'));
  it('什麼都沒有：未歸位', () => expect(placePhoto({})).toEqual({ poi: null, how: 'none', km: null, lat: null, lon: null }));
  it('有實際軌跡時，只有時間的照片改用軌跡位置', () => {
    process.env.TZ = 'Asia/Taipei';
    const track = parseGpx(fixture('ride_beiyi.gpx').toString());
    const r = placePhoto({ time: '2027-01-02T14:12:00' }, track);
    expect(r.how).toBe('track');
    expect(r.poi).toMatch(/礁溪/);
  });
  it('有 GPS 的照片不受軌跡影響', () => {
    const track = parseGpx(fixture('ride_beiyi.gpx').toString());
    expect(placePhoto({ ...SIGN_777, time: '2027-01-02T14:12:00' }, track).how).toBe('gps');
  });
});
