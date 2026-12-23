/**
 * Tiny localStorage wrapper. Everything a viewer tweaks (colour scheme, departure time,
 * stays, layer toggles…) is remembered per browser under the "moto0102." prefix.
 * Storage can be missing or throw (private mode, sandboxed frames) — callers always get a default.
 */
const PREFIX = 'moto0102.';

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(PREFIX + key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch (e) {
      /* storage unavailable – ignore */
    }
  },
};
