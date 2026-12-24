/**
 * Time model — turns a departure time into an arrival time for every km of the route.
 *
 * How it works
 *  1. rideMin(km): riding minutes from the start, from each leg's routing-engine time.
 *     Normal mode scales Valhalla's estimate to match Google's 6 h 45 min (405 / 491);
 *     "保守估時" uses Valhalla's slower estimate unchanged.
 *  2. simulate(start): walks the planned stops and the 大曼 gate in route order:
 *       - at the gate, wait for the next open window (08:00 / 12:00 / 17:30, 30 min each)
 *       - at a stop that is not open yet, wait for it; one that is (nearly) closed is skipped
 *       - otherwise add the stop's stay time
 *     It records arrival ('a') and departure ('d') marks: [km, minutes, type].
 *  3. clockAt(km) interpolates from the last mark before km.
 */
import { D, POIS, GATE } from '../core/data.js';
import { S, route, inVar, kmOf } from '../core/state.js';

export const SUNSET = 17 * 60 + 16; // 2027-01-02, Yilan/Taipei
export const SMIN = 4 * 60; // departure slider range
export const SMAX = 11 * 60;

/** Stay time for a planned stop (user override wins). */
export const stayOf = (p) => (p.plan ? (S.stays[p.name] ?? p.stay ?? 0) : 0);

/** Planned stops on the current variant. */
export const stops = () => POIS.filter((p) => inVar(p) && p.plan && stayOf(p) > 0);

/** Riding minutes from the start to km (no stops). */
export function rideMin(km) {
  const legs = route().legs;
  let m = 0;
  let a = 0;
  for (const l of legs) {
    const b = a + l.km;
    if (km >= b) m += l.min;
    else {
      if (km > a) m += (l.min * (km - a)) / (b - a);
      break;
    }
    a = b;
  }
  const valhallaTotal = D.routes.coast.legs.reduce((s, l) => s + l.min, 0);
  return m * (S.slow ? 1 : 405 / valhallaTotal);
}

/** The first gate window still open at arrival time tg → {tg, w (wait), open (pass time), win (window start)}. */
export function passGate(tg) {
  const win = GATE.win.find(([, b]) => tg <= b);
  if (!win) return { tg, w: null, open: null, win: null }; // missed the last window today
  return { tg, w: Math.max(0, win[0] - tg), open: Math.max(win[0], tg), win: win[0] };
}

/** Arrive at a planned stop at t → departure time, or null when it is (nearly) closed and skipped. */
export function visitStop(p, t, res) {
  if (p.close != null && t > p.close - 15) {
    res.skip.add(p.name);
    return null;
  }
  if (p.open != null && t < p.open) {
    res.wait.set(p.name, p.open - t);
    t = p.open;
  }
  return t + stayOf(p);
}

/** Run the day forward from `start` (minutes). Pure: depends only on settings. */
export function simulate(start) {
  const events = [...stops().map((p) => ({ k: kmOf(p), p })), { k: GATE.km, gate: true }].sort((a, b) => a.k - b.k);
  let t = start;
  let prev = 0;
  const marks = [];
  const res = { gate: null, skip: new Set(), wait: new Map() };
  for (const e of events) {
    t += rideMin(e.k) - rideMin(prev);
    prev = e.k;
    marks.push([e.k, t, 'a']);
    if (e.gate) {
      res.gate = passGate(t);
      t = res.gate.open === null ? t + 600 : res.gate.open; // missed every window: assume the next morning
    } else {
      const out = visitStop(e.p, t, res);
      if (out == null) continue; // skipped: no departure mark
      t = out;
    }
    marks.push([e.k, t, 'd']);
  }
  res.marks = marks;
  return res;
}

/** Memoised simulation for the current settings. */
let cache = null;
export function sim(start = S.start) {
  const key = start + '|' + S.variant + '|' + S.slow + '|' + JSON.stringify(S.stays);
  if (!cache || cache.key !== key) {
    cache = simulate(start);
    cache.key = key;
  }
  return cache;
}

/** Arrival clock time (minutes) at km. */
export function clockAt(km, start = S.start) {
  const s = sim(start);
  let t = start;
  let k0 = 0;
  for (const [k, tt] of s.marks) {
    if (k < km - 0.05) {
      t = tt;
      k0 = k;
    } else break;
  }
  return t + rideMin(km) - rideMin(k0);
}

/** Gate result: { tg arrival, w wait, open pass time, win window start } */
export const gateInfo = (start = S.start) => sim(start).gate;

/**
 * Latest departure that still reaches the gate `GATE.arrive_before` minutes before 12:00.
 * Binary search works because gate arrival never decreases as departure gets later.
 */
export function suggestStart() {
  let lo = SMIN;
  let hi = SMAX;
  const target = 720 - GATE.arrive_before;
  if (simulate(lo).gate.tg > target) return lo;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2;
    if (simulate(m).gate.tg <= target) lo = m;
    else hi = m;
  }
  return Math.floor(lo / 5) * 5;
}

/** "HH:MM" (⁺¹ after midnight). */
export function fmt(t) {
  t = Math.round(t);
  const d = Math.floor(t / 1440);
  t = ((t % 1440) + 1440) % 1440;
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + (d > 0 ? '⁺¹' : '');
}

/** Opening status of a POI at clock time t → {s:'early'|'closed', txt} | null */
export function status(p, t) {
  if (p.plan && sim().skip.has(p.name)) return { s: 'closed', txt: '到時已打烊，略過' };
  if (p.open != null && t < p.open) return { s: 'early', txt: '還沒開' };
  if (p.close != null && t > p.close) return { s: 'closed', txt: '可能已打烊' };
  return null;
}
