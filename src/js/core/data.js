/**
 * The route book data, produced by scripts/build_data.py and inlined into index.html
 * as <script type="application/json" id="data">.
 *
 * Shape (see README "資料格式"):
 *   grid    – DEM: { w, h, W, E, S, N, b64 }  (Int16 metres, north row first)
 *   routes  – { coast|beiyi: { pts:[[lon,lat,km]], legs:[{km,min}], prof:[[km,elev]], total } }
 *   pois    – curated stops (see scripts/pois_def.py)
 *   roads   – { variant: [[fromKm,toKm,type,number,label]] }  type p=省道 c=縣道 u=市區
 *   places, remind, gate, lights, bkm
 */
export const D = window.__DATA__ || JSON.parse(document.getElementById('data').textContent);

/** POIs get a stable index (used in data-i attributes) and a gate flag for the 大曼 checkpoint. */
export const POIS = D.pois;
POIS.forEach((p, i) => {
  p.i = i;
  if (p.name.startsWith('北橫大曼')) p.gate = 1;
});

/** Route polylines as objects, per variant. */
export const ROUTE_PTS = {};
for (const v in D.routes) ROUTE_PTS[v] = D.routes[v].pts.map((p) => ({ lon: p[0], lat: p[1], km: p[2] }));

export const GATE = D.gate;
