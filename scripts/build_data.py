"""Build data/data.json for the page from raw route/DEM/POI data.
Inputs (data/): raw.json (main loop from browser export: legs+grid+osm), beiyi_raw.json (礁溪→北宜→台北),
links.json (curated links per POI name), user_links.json (optional export from the app),
scripts/pois_def.py (curated stops, roads, reminders, gate).
"""

import json, math, base64, os, sys

H = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(H, "..", "data")
raw = json.load(open(f"{D}/raw.json"))
bei = json.load(open(f"{D}/beiyi_raw.json"))
links = json.load(open(f"{D}/links.json"))
# Optional: links exported from the app (「我的連結備份 → 匯出」) and committed to the repo.
user_links = json.load(open(f"{D}/user_links.json")).get("notes", []) if os.path.exists(f"{D}/user_links.json") else []
G = raw["grid"]
w, h = G["w"], G["h"]
E = list(memoryview(base64.b64decode(G["b64"])).cast("h"))


def elev(lon, lat):
    fx = (lon - G["W"]) / (G["E"] - G["W"]) * (w - 1)
    fy = (G["N"] - lat) / (G["N"] - G["S"]) * (h - 1)
    i = max(0, min(w - 2, int(fx)))
    j = max(0, min(h - 2, int(fy)))
    a = fx - i
    b = fy - j
    g = lambda x, y: E[y * w + x]
    return g(i, j) * (1 - a) * (1 - b) + g(i + 1, j) * a * (1 - b) + g(i, j + 1) * (1 - a) * b + g(i + 1, j + 1) * a * b


def hv(a, b):
    r = math.pi / 180
    dy = (b[1] - a[1]) * r
    dx = (b[0] - a[0]) * r * math.cos(a[1] * r)
    return 6371 * math.hypot(dx, dy)


def cum(pts, k0=0):
    out = []
    k = k0
    for i, p in enumerate(pts):
        if i:
            k += hv(pts[i - 1], p)
        out.append([p[0], p[1], k])
    return out


# main loop full points
mp = []
for L in raw["legs"]:
    for i, p in enumerate(L["pts"]):
        if mp and i == 0:
            continue
        mp.append(p[:2])
coast = cum(mp)
B_KM = 170.6
common = [p for p in coast if p[2] <= B_KM]
bp = cum([p[:2] for p in bei["leg"]["pts"]], 0)
beiyi = common + [[p[0], p[1], B_KM + p[2]] for p in bp[1:]]
LX = 111.32 * math.cos(math.radians(24.84))
LY = 110.9


def rdp(P, eps=0.012):
    xy = [((p[0] - 121.64) * LX, (p[1] - 24.84) * LY) for p in P]
    keep = [0] * len(P)
    keep[0] = keep[-1] = 1
    st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        ax, ay = xy[a]
        bx, by = xy[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-9
        mi, md = -1, 0
        for i in range(a + 1, b):
            d = abs(dy * (xy[i][0] - ax) - dx * (xy[i][1] - ay)) / L
            if d > md:
                mi, md = i, d
        if md > eps:
            keep[mi] = 1
            st += [(a, mi), (mi, b)]
    return [[round(P[i][0], 5), round(P[i][1], 5), round(P[i][2], 2)] for i in range(len(P)) if keep[i]]


def prof(P):
    out = []
    j = 0
    k = 0.0
    tot = P[-1][2]
    while k <= tot:
        while j < len(P) - 2 and P[j + 1][2] < k:
            j += 1
        a, b = P[j], P[j + 1]
        t = (k - a[2]) / max(1e-9, b[2] - a[2])
        out.append([round(k, 2), elev(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)])
        k += 0.2
    el = [p[1] for p in out]
    sm = [sum(el[max(0, i - 3) : i + 4]) / len(el[max(0, i - 3) : i + 4]) for i in range(len(el))]
    return [[p[0], round(s)] for p, s in zip(out, sm)]


LEGS = [{"km": round(L["km"], 1), "min": round(L["min"])} for L in raw["legs"]]
routes = {
    "coast": {"pts": rdp(coast), "legs": LEGS, "prof": prof(coast), "total": round(coast[-1][2], 1)},
    "beiyi": {
        "pts": rdp(beiyi),
        "legs": LEGS[:2] + [{"km": round(bei["leg"]["km"], 1), "min": round(bei["leg"]["min"])}],
        "prof": prof(beiyi),
        "total": round(beiyi[-1][2], 1),
    },
}


def proj(P, lat, lon):
    c = math.cos(math.radians(lat))
    best = (1e9, 0)
    for p in P[::2]:
        d = math.hypot((p[0] - lon) * c, (p[1] - lat)) * 111.2
        if d < best[0]:
            best = (d, p[2])
    return best


def atkm(P, k):
    for i in range(1, len(P)):
        if P[i][2] >= k:
            a, b = P[i - 1], P[i]
            t = (k - a[2]) / max(1e-9, b[2] - a[2])
            return a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t
    return P[-1][1], P[-1][0]


sys.path.insert(0, H)
from pois_def import POIS, PLACES, ROADS, REMIND, GATE

out = []
for p in POIS:
    v = p.get("v", "all")
    P = {"all": coast, "coast": coast, "beiyi": beiyi}[v]
    if p.get("lat") is None:
        p["lat"], p["lon"] = atkm(P, p["km"])
        p["off"] = 0
    else:
        d, k = proj(P, p["lat"], p["lon"])
        p["off"] = round(d * 1000)
        if p.get("km") is None:
            p["km"] = k
        if p["off"] > 800:
            print("FAR", p["name"], p["off"])
    p["km"] = round(p["km"], 1)
    p["lat"] = round(p["lat"], 5)
    p["lon"] = round(p["lon"], 5)
    L = list(links.get(p.get("lk", p["name"])) or [])
    L += [
        {"t": n.get("t") or "我的連結", "u": n["u"], "s": n.get("s", "web")}
        for n in user_links
        if n.get("poi") == p["name"] and str(n.get("u", "")).startswith("https://")
    ]
    if L:
        p["links"] = L
    p.pop("lk", None)
    out.append(p)
# night lights from OSM amenities (towns)
lights = []
for e in raw["osm"] + bei["osm"]:
    if e.get("lat") is None:
        continue
    lights.append([round(e["lon"], 4), round(e["lat"], 4)])
lights = [list(x) for x in {tuple(x) for x in lights}]
data = {
    "grid": G,
    "routes": routes,
    "pois": out,
    "places": PLACES,
    "roads": ROADS,
    "remind": REMIND,
    "gate": GATE,
    "lights": lights,
    "bkm": B_KM,
}
json.dump(data, open(f"{D}/data.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("ok", len(out), "pois", len(lights), "lights", {k: (len(r["pts"]), r["total"]) for k, r in routes.items()})
