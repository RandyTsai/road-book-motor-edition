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

/**
 * Readers for one TIFF block (offsets are relative to the TIFF header at byte `t`).
 * Kept as small single-purpose functions so each stays easy to test.
 */
function tiffReader(v, t) {
  const le = v.getUint16(t) === 0x4949; // "II" = little endian, "MM" = big endian
  const u16 = (p) => v.getUint16(p, le);
  const u32 = (p) => v.getUint32(p, le);
  return { v, t, u16, u32 };
}

/** One IFD → { tag: {type, count, at (absolute offset of the value), raw (offset of the 4-byte slot)} } */
function readIfd(r, off) {
  const tags = {};
  const p = r.t + off;
  const n = r.u16(p);
  for (let i = 0; i < n; i++) {
    const e = p + 2 + i * 12;
    const type = r.u16(e + 2);
    const count = r.u32(e + 4);
    // values that fit in 4 bytes are stored inline, otherwise this is an offset
    const at = (TYPE_SIZE[type] || 1) * count > 4 ? r.t + r.u32(e + 8) : e + 8;
    tags[r.u16(e)] = { type, count, at, raw: e + 8 };
  }
  return tags;
}

function ascii(r, tag) {
  let s = '';
  for (let i = 0; i < tag.count - 1; i++) s += String.fromCharCode(r.v.getUint8(tag.at + i));
  return s;
}

const rational = (r, p) => {
  const d = r.u32(p + 4);
  return d ? r.u32(p) / d : 0;
};

/** GPS coordinates are three rationals (degrees, minutes, seconds); ref 'S' or 'W' makes them negative. */
function coord(r, tag, refTag, negRef) {
  const deg = rational(r, tag.at) + rational(r, tag.at + 8) / 60 + rational(r, tag.at + 16) / 3600;
  const ref = refTag ? String.fromCharCode(r.v.getUint8(refTag.at)) : '';
  return ref === negRef ? -deg : deg;
}

/** "YYYY:MM:DD HH:MM:SS" → "YYYY-MM-DDTHH:MM:SS", or undefined for empty / zero dates. */
export function exifTime(stamp) {
  const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(stamp || '');
  return m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : undefined;
}

/** Capture time: DateTimeOriginal in the Exif sub-IFD, else DateTime in IFD0. */
function readTime(r, ifd0) {
  const ex = ifd0[EXIF_IFD] ? readIfd(r, r.u32(ifd0[EXIF_IFD].raw)) : {};
  const tag = ex[DATETIME_ORIGINAL] || ifd0[DATETIME];
  return tag ? exifTime(ascii(r, tag)) : undefined;
}

/** GPS position from the GPS sub-IFD, or null. */
function readGps(r, ifd0) {
  const g = ifd0[GPS_IFD] ? readIfd(r, r.u32(ifd0[GPS_IFD].raw)) : {};
  if (!g[2] || !g[4]) return null;
  const lat = coord(r, g[2], g[1], 'S');
  const lon = coord(r, g[4], g[3], 'W');
  return lat || lon ? { lat, lon } : null; // 0,0 = the camera wrote an empty position
}

function parseTiff(v, t) {
  const r = tiffReader(v, t);
  const ifd0 = readIfd(r, r.u32(t + 4));
  const out = { ...readGps(r, ifd0) };
  const time = readTime(r, ifd0);
  if (time) out.time = time;
  return out;
}
