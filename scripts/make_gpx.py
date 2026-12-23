"""Write gpx/*.gpx for both return variants from data/data.json (track from full-resolution route + key waypoints)."""

import json, os, html

H = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(H, "..")
d = json.load(open(f"{R}/data/data.json"))
CAT = {
    "wp": "途經點",
    "sign": "打卡・路標",
    "scenic": "景點",
    "cafe": "咖啡・小吃",
    "store": "便利商店",
    "gas": "加油站",
}
for v, name in [("beiyi", "1/2 北橫・礁溪・北宜夜景回程"), ("coast", "1/2 北橫・礁溪・濱海平溪環線")]:
    r = d["routes"][v]
    x = html.escape
    w = [
        p
        for p in d["pois"]
        if p.get("v", "all") in ("all", v) and (p["cat"] == "wp" or p["pri"] > 1 or p.get("plan") or p.get("rec"))
    ]
    s = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="moto0102" xmlns="http://www.topografix.com/GPX/1/1">',
        f"<metadata><name>{x(name)}</name></metadata>",
    ]
    for p in w:
        s.append(
            f'<wpt lat="{p["lat"]}" lon="{p["lon"]}"><name>{x((p.get("letter","")+" " if p.get("letter") else "")+p["name"])}</name><desc>{x(p.get("note",""))}</desc><type>{CAT[p["cat"]]}</type></wpt>'
        )
    s.append(f"<trk><name>{x(name)}</name><trkseg>")
    prof = r["prof"]
    ele = lambda k: prof[min(len(prof) - 1, int(k / 0.2))][1]
    s += [f'<trkpt lat="{p[1]}" lon="{p[0]}"><ele>{max(0,ele(p[2]))}</ele></trkpt>' for p in r["pts"]]
    s.append("</trkseg></trk></gpx>")
    open(f"{R}/gpx/moto0102_{v}.gpx", "w", encoding="utf-8").write("\n".join(s))
    print(v, len(r["pts"]), "pts", len(w), "wpts")
