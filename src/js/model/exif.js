/**
 * Minimal EXIF reader for JPEG photos: GPS position and capture time only.
 *
 * Why not a library: we need ~3 tags, and the page must stay a single offline file.
 * Must run on the ORIGINAL file bytes — re-encoding through <canvas> strips EXIF.
 *
 * JPEG layout: FFD8 (SOI) then segments [FFxx][len16][payload]. EXIF lives in APP1 (FFE1)
 * starting with "Exif\0\0", followed by a TIFF header (II = little endian, MM = big endian)
 * and IFDs (tables of 12-byte entries: tag, type, count, value-or-offset).
 */

const EXIF_IFD = 0x8769; // pointer to the Exif sub-IFD
const GPS_IFD = 0x8825; // pointer to the GPS sub-IFD
const DATETIME_ORIGINAL = 0x9003; // "YYYY:MM:DD HH:MM:SS", camera local time
const DATETIME = 0x0132; // fallback: last modification time in IFD0
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

/**
 * @param {ArrayBuffer} buf original file bytes
 * @returns {{lat?:number, lon?:number, time?:string}} time is ISO-like local "YYYY-MM-DDTHH:MM:SS"
 */
export function readExif(buf) {
  try {
    const v = new DataView(buf);
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return {}; // not a JPEG
    let o = 2;
    while (o + 4 <= v.byteLength) {
      const marker = v.getUint16(o);
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break; // bad data or start of image data
      const len = v.getUint16(o + 2);
      if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966 /* "Exif" */) return parseTiff(v, o + 10);
      o += 2 + len;
    }
  } catch (e) {
    /* truncated or malformed file — treat as "no EXIF" */
  }
  return {};
}

function parseTiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (p) => v.getUint16(p, le);
  const u32 = (p) => v.getUint32(p, le);

  /** Read an IFD at offset `off` (relative to the TIFF header) into { tag: entry }. */
  const readIfd = (off) => {
    const tags = {};
    const p = t + off;
    const n = u16(p);
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12;
      const type = u16(e + 2);
      const count = u32(e + 4);
      // values that fit in 4 bytes are stored inline, otherwise this is an offset
      const at = (TYPE_SIZE[type] || 1) * count > 4 ? t + u32(e + 8) : e + 8;
      tags[u16(e)] = { type, count, at, raw: e + 8 };
    }
    return tags;
  };
  const ascii = (tag) => {
    let s = '';
    for (let i = 0; i < tag.count - 1; i++) s += String.fromCharCode(v.getUint8(tag.at + i));
    return s;
  };
  const rational = (p) => {
    const d = u32(p + 4);
    return d ? u32(p) / d : 0;
  };
  /** GPS coordinates are three rationals: degrees, minutes, seconds. */
  const dms = (tag) => rational(tag.at) + rational(tag.at + 8) / 60 + rational(tag.at + 16) / 3600;

  const out = {};
  const ifd0 = readIfd(u32(t + 4));

  let stamp = null;
  if (ifd0[EXIF_IFD]) {
    const ex = readIfd(u32(ifd0[EXIF_IFD].raw));
    if (ex[DATETIME_ORIGINAL]) stamp = ascii(ex[DATETIME_ORIGINAL]);
  }
  if (!stamp && ifd0[DATETIME]) stamp = ascii(ifd0[DATETIME]);
  const m = stamp && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(stamp);
  if (m && m[1] !== '0000') out.time = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;

  if (ifd0[GPS_IFD]) {
    const g = readIfd(u32(ifd0[GPS_IFD].raw));
    if (g[2] && g[4]) {
      const latRef = g[1] ? String.fromCharCode(v.getUint8(g[1].at)) : 'N';
      const lonRef = g[3] ? String.fromCharCode(v.getUint8(g[3].at)) : 'E';
      const lat = dms(g[2]) * (latRef === 'S' ? -1 : 1);
      const lon = dms(g[4]) * (lonRef === 'W' ? -1 : 1);
      if (Number.isFinite(lat) && Number.isFinite(lon) && (lat || lon)) Object.assign(out, { lat, lon });
    }
  }
  return out;
}
