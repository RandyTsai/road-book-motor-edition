/**
 * Lighting that follows the timeline: sun direction and colour, dusk tint, night veil and town lights.
 */
import { U, sunLight, hemi } from './renderer.js';
import { lightsMat } from './nightLights.js';
import { sunPos } from '../model/sun.js';
import { fmt } from '../model/time.js';
import { S, vis } from '../core/state.js';
import { $ } from '../core/dom.js';

/** @param {number} min clock minutes at the current timeline position */
export function applySun(min) {
  let alt = 0.6;
  let az = 2.6; // fixed afternoon light when "光影跟著時間" is off
  if (S.sunOn) ({ alt, az } = sunPos(min));
  const a = Math.max(alt, 0.05);
  U.ldir.value.set(Math.sin(az) * Math.cos(a), Math.sin(a), -Math.cos(az) * Math.cos(a)).normalize();
  // 0 at night … 1 in daylight (fades between -5° and +7° sun altitude)
  const day = S.sunOn ? Math.min(1, Math.max(0, ((alt * 180) / Math.PI + 5) / 12)) : 1;
  U.sunI.value = day;
  U.night.value = (1 - day) * 0.8;
  sunLight.position.copy(U.ldir.value).multiplyScalar(100);
  sunLight.intensity = 1.7 * day;
  hemi.intensity = 0.35 + 0.9 * day;
  hemi.color.setRGB(0.6 + 0.4 * day, 0.65 + 0.35 * day, 0.85 + 0.15 * day);
  const golden = S.sunOn && alt > 0 && alt < 0.22 ? 1 - alt / 0.22 : 0;
  sunLight.color.setRGB(1, 0.95 - 0.25 * golden, 0.88 - 0.45 * golden);
  lightsMat.opacity = vis.lights ? (1 - day) * 0.95 : 0;
  $('stage').classList.toggle('night', day < 0.45);
  document.documentElement.style.setProperty('--sky', `rgba(15,22,38,${((1 - day) * 0.88).toFixed(2)})`);
  $('sunbadge').textContent = S.sunOn ? (day > 0.6 ? '☀' : day > 0.05 ? '🌇' : '🌙') + ' ' + fmt(min) : '';
}
