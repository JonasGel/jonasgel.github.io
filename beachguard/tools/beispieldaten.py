#!/usr/bin/env python3
"""Erzeugt Beispieldaten für die Beachguard-Ansicht (data/*.json).

Aufruf:  python3 beachguard/tools/beispieldaten.py
Sobald echte Stationen senden, wird dieses Skript nicht mehr gebraucht:
dann schreibt das Backend dieselben Dateien (gleiches Format) oder die
Ansicht liest eine API (siehe beachguard/README.md).
"""
import json, math, random
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data"
END = datetime(2026, 12, 5, 14, 0, tzinfo=timezone.utc)
STEP = timedelta(minutes=15)
POINTS = 48 * 4  # 48 Stunden

STATIONS = [
    dict(id="bg-neustadt-01", name="Neustadt in Holstein", location="Seebrücke Pelzerhaken",
         lat=54.0886, lon=10.8496, seed=1, water=6.3, wave=22),
    dict(id="bg-timmendorf-01", name="Timmendorfer Strand", location="Seeschlösschenbrücke",
         lat=53.9925, lon=10.7826, seed=2, water=5.9, wave=35),
]

def r(x, n=1):
    return None if x is None else (round(x) if n == 0 else round(x, n))

def series(st):
    rnd = random.Random(st["seed"])
    pts, batt = [], 3.98
    for i in range(POINTS):
        t = END - STEP * (POINTS - 1 - i)
        h = t.hour + t.minute / 60 + 1  # Ortszeit (MEZ)
        day = max(0.0, math.sin(math.pi * (h - 8.3) / 7.9)) if 8.3 < h < 16.2 else 0.0
        tide = math.sin(2 * math.pi * i / (12.42 * 4))
        air = 3.0 + 2.6 * day + rnd.gauss(0, 0.25)
        solar = 2200 * day * rnd.uniform(0.4, 1.0)
        batt += solar / 1e6 * 0.9 - 0.0004
        batt = min(4.15, max(3.5, batt))
        pts.append({
            "v": 1,
            "id": st["id"],
            "seq": i + 1,
            "ts": t.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "water_temp_c": r(st["water"] + 0.25 * day + rnd.gauss(0, 0.05)),
            "air_temp_c": r(air),
            "air_rh_pct": r(min(99, 90 - 12 * day + rnd.gauss(0, 2)), 0),
            "uv_index": r(0.9 * day + max(0, rnd.gauss(0, 0.03))),
            "water_level_cm": r(4 * tide + rnd.gauss(0, 1.5), 0),
            "wave_height_cm": r(max(2, st["wave"] + 10 * math.sin(i / 23) + rnd.gauss(0, 4)), 0),
            "battery_v": r(batt, 2),
            "battery_pct": r(max(0, min(100, (batt - 3.5) / 0.65 * 100)), 0),
            "solar_v": r(min(6.2, 0.3 + solar / 330), 2),
            "rssi_dbm": r(-95 + rnd.gauss(0, 3), 0),
        })
    return pts

def main():
    OUT.mkdir(exist_ok=True)
    index = {"v": 1, "demo": True, "stations": []}
    for st in STATIONS:
        meta = {k: st[k] for k in ("id", "name", "location", "lat", "lon")}
        hist = series(st)
        doc = {"v": 1, "demo": True, "station": meta, "latest": hist[-1], "history": hist}
        (OUT / f"{st['id']}.json").write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n")
        index["stations"].append(meta)
    (OUT / "stations.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n")
    print("geschrieben:", ", ".join(p.name for p in sorted(OUT.glob("*.json"))))

if __name__ == "__main__":
    main()
