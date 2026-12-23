/**
 * Sun position for 2 Jan 2027 near Yilan (lat 24.85°N). Good to a degree or two – plenty for lighting.
 * @param {number} min clock minutes
 * @returns {{alt:number, az:number}} radians; az measured clockwise from north
 */
export function sunPos(min) {
  const lat = (24.85 * Math.PI) / 180;
  const dec = (-22.9 * Math.PI) / 180; // solar declination on 2 Jan
  const H = (((min - 718) / 4) * Math.PI) / 180; // hour angle; solar noon ≈ 11:58
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H));
  return { alt, az };
}
