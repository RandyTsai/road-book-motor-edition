import { describe, it, expect, beforeEach } from 'vitest';
import { esc, isSafeUrl } from '../../src/js/core/dom.js';
import { yOf, elevAt, levelTop, TH, STEP, KMAX } from '../../src/js/core/heights.js';
import { rrSD, RR } from '../../src/js/core/geo.js';
import { S } from '../../src/js/core/state.js';

describe('esc：放進 HTML 前跳脫（防 XSS）', () => {
  it('跳脫 5 個特殊字元', () => expect(esc(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'));
  it('null / undefined 變成空字串', () => {
    expect(esc(null)).toBe('');
    expect(esc(undefined)).toBe('');
  });
  it('數字轉成文字', () => expect(esc(42)).toBe('42'));
});

describe('isSafeUrl：只接受 https 連結', () => {
  it.each([
    ['https://www.threads.com/@a/post/X', true],
    ['  https://x.com/a  ', true],
    ['http://example.com', false],
    ['javascript:alert(1)', false],
    ['https://a b.com', false],
    ['', false],
    [null, false],
  ])('%s → %s', (u, ok) => expect(isSafeUrl(u)).toBe(ok));
});

describe('heights：海拔換算成場景高度', () => {
  beforeEach(() => Object.assign(S, { mode: 'real', ex: 2.5, gap: 0.35 }));
  it('寫實模式：海拔 × 誇張倍率', () => expect(yOf(1000)).toBeCloseTo(2.5));
  it('寫實模式：海面下最多到 −40 m', () => expect(yOf(-500)).toBeCloseTo(-0.1));
  it('分層模式：海平面是 0', () => {
    S.mode = 'layer';
    expect(yOf(0)).toBe(0);
  });
  it('分層模式：同一層的高度都一樣，下一層更高', () => {
    S.mode = 'layer';
    expect(yOf(250)).toBe(yOf(350));
    expect(yOf(450)).toBeGreaterThan(yOf(350));
    expect(yOf(250)).toBe(levelTop(1));
  });
  it('爆炸間距會讓上層更高', () => {
    const a = levelTop(3);
    S.gap = 1;
    expect(levelTop(3)).toBeGreaterThan(a);
  });
  it('常數合理', () => {
    expect(STEP).toBe(200);
    expect(TH).toBeCloseTo(0.5);
    expect(KMAX).toBeGreaterThan(5);
  });
  it('elevAt：台北市區低、北橫山區高；兩種模式都取得到', () => {
    expect(elevAt(121.517, 25.046)).toBeLessThan(100);
    expect(elevAt(121.45, 24.65)).toBeGreaterThan(500);
    S.mode = 'layer';
    expect(elevAt(121.45, 24.65)).toBeGreaterThan(500);
  });
});

describe('rrSD：圓角地圖範圍的距離函式', () => {
  it('中心在範圍內（負值）', () => expect(rrSD(0, 0)).toBeLessThan(0));
  it('範圍外是正值', () => expect(rrSD(RR.hx + 5, 0)).toBeGreaterThan(0));
});
