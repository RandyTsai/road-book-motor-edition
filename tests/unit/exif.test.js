import { describe, it, expect } from 'vitest';
import { readExif, exifTime } from '../../src/js/model/exif.js';
import { fixture } from './helpers.js';

const buf = (name) => {
  const b = fixture(name);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

describe('readExif：讀照片的 GPS 與拍攝時間', () => {
  it('有 GPS 的照片讀得到經緯度與時間', () => {
    const e = readExif(buf('gps_777.jpg'));
    expect(e.lat).toBeCloseTo(24.6115, 3);
    expect(e.lon).toBeCloseTo(121.4874, 3);
    expect(e.time).toBe('2027-01-02T12:50:10');
  });
  it('只有時間的照片沒有經緯度', () => {
    const e = readExif(buf('time_jiaoxi.jpg'));
    expect(e.lat).toBeUndefined();
    expect(e.time).toBe('2027-01-02T14:12:00');
  });
  it('沒有 EXIF 的照片回傳空物件', () => expect(readExif(buf('no_exif.jpg'))).toEqual({}));
  it('不是 JPEG（例如 PNG 開頭）回傳空物件', () => expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toEqual({}));
  it('壞掉的檔案不會丟出錯誤', () => expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 20, 0x45, 0x78, 0x69, 0x66, 0, 0]).buffer)).toEqual({}));
});

describe('readExif：其他格式', () => {
  it('南半球、西經的座標是負數；時間只寫在 IFD0 也讀得到', () => {
    const e = readExif(buf('sw_ifd0time.jpg'));
    expect(e.lat).toBeCloseTo(-33.86, 2);
    expect(e.lon).toBeCloseTo(-151.2, 2);
    expect(e.time).toBe('2027-01-02T09:30:00');
  });
  it('全部是 0 的時間視為沒有時間', () => expect(readExif(buf('zero_time.jpg')).time).toBeUndefined());
});

describe('exifTime', () => {
  it('轉換格式', () => expect(exifTime('2027:01:02 14:12:00')).toBe('2027-01-02T14:12:00'));
  it('空字串或格式不對回傳 undefined', () => {
    expect(exifTime('')).toBeUndefined();
    expect(exifTime(null)).toBeUndefined();
  });
});

describe('readExif：不完整的 GPS', () => {
  it('0,0 的位置視為沒有 GPS', () => expect(readExif(buf('zero_gps.jpg')).lat).toBeUndefined());
  it('只有緯度沒有經度，視為沒有 GPS', () => expect(readExif(buf('lat_only.jpg')).lat).toBeUndefined());
});
