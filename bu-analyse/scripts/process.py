import pandas as pd
import numpy as np
import openpyxl
import json
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "BÜ-Daten")
OUT = os.path.join(ROOT, "bu-analyse")

CUTOFF = pd.Timestamp("2026-05-20")

NAMES = {
    "1040074BU080-095.xlsx": "1040074 BÜ080-095",
    "1121019BU026-514.xlsx": "1121019 BÜ026-514",
    "1122002BU005-736.xlsx": "1122002 BÜ005-736",
    "1210030BU035-593.xlsx": "1210030 BÜ035-593",
    "1210030BU036-204.xlsx": "1210030 BÜ036-204",
    "1210030BU039-948.xlsx": "1210030 BÜ039-948",
    "AKSS---BU002-471.xlsx": "AKSS BÜ002-471",
}

def load(fpath):
    wb = openpyxl.load_workbook(fpath, read_only=True, data_only=True)
    ws = wb["Export"]
    rows = ws.iter_rows(min_row=2, values_only=True)
    data = []
    for r in rows:
        ts, temp, hum, pres, aussen = r[0], r[1], r[2], r[3], r[4]
        if ts is None or temp is None or aussen is None:
            continue
        data.append((ts, temp, aussen))
    wb.close()
    df = pd.DataFrame(data, columns=["ts", "raum", "aussen"])
    df["ts"] = pd.to_datetime(df["ts"])
    df = df.set_index("ts").sort_index()
    return df

def hourly(df):
    h = df.resample("1h").mean().dropna()
    h["delta"] = h["raum"] - h["aussen"]
    return h

def daily(h):
    d = h.resample("1D").agg(
        raum_mean=("raum", "mean"),
        raum_max=("raum", "max"),
        aussen_mean=("aussen", "mean"),
        aussen_max=("aussen", "max"),
        delta_mean=("delta", "mean"),
        delta_max=("delta", "max"),
    )
    d = d.dropna()
    return d

results = {}
daily_out = {}

for fname, label in NAMES.items():
    fpath = os.path.join(SRC, fname)
    df = load(fpath)
    h = hourly(df)
    h["period"] = np.where(h.index < CUTOFF, "vorher", "nachher")
    d = daily(h)
    d["period"] = np.where(d.index < CUTOFF, "vorher", "nachher")

    # binned comparison by outdoor temp (2°C bins), daytime hours 10-18 for stronger sun effect
    day_h = h.between_time("10:00", "18:00").copy()
    day_h["bin"] = (day_h["aussen"] // 2 * 2).astype(int)

    bins = []
    for b, grp in day_h.groupby("bin"):
        v = grp[grp["period"] == "vorher"]["delta"]
        n = grp[grp["period"] == "nachher"]["delta"]
        if len(v) >= 15 and len(n) >= 15:
            bins.append({
                "bin": int(b),
                "vorher_mean": round(float(v.mean()), 2),
                "vorher_n": int(len(v)),
                "nachher_mean": round(float(n.mean()), 2),
                "nachher_n": int(len(n)),
                # effect = mit Thermoshield minus ohne Thermoshield: negative = Delta kleiner geworden (Anstrich wirkt)
                "effect": round(float(n.mean() - v.mean()), 2),
            })
    bins.sort(key=lambda x: x["bin"])

    # overall effect: weighted mean of effect across bins with bin>=20°C Außentemperatur (Delta-Berechnung nur ab 20°C), weight = min(n)
    relevant = [b for b in bins if b["bin"] >= 20]
    if relevant:
        w = sum(min(b["vorher_n"], b["nachher_n"]) for b in relevant)
        overall_effect = sum(b["effect"] * min(b["vorher_n"], b["nachher_n"]) for b in relevant) / w
    else:
        overall_effect = None

    results[label] = {
        "file": fname,
        "n_hours": int(len(h)),
        "date_range": [str(h.index.min().date()), str(h.index.max().date())],
        "bins": bins,
        "overall_effect": round(overall_effect, 2) if overall_effect is not None else None,
        "vorher_days": int((d["period"] == "vorher").sum()),
        "nachher_days": int((d["period"] == "nachher").sum()),
    }

    daily_out[label] = [
        {
            "date": str(idx.date()),
            "raum_mean": round(row.raum_mean, 1),
            "raum_max": round(row.raum_max, 1),
            "aussen_mean": round(row.aussen_mean, 1),
            "aussen_max": round(row.aussen_max, 1),
            "delta_mean": round(row.delta_mean, 1),
            "delta_max": round(row.delta_max, 1),
            "period": row.period,
        }
        for idx, row in d.iterrows()
    ]
    print(label, "done. overall_effect=", results[label]["overall_effect"], "bins=", len(bins))

with open(os.path.join(OUT, "summary.json"), "w", encoding="utf-8") as f:
    json.dump({"cutoff": str(CUTOFF.date()), "crossings": results}, f, ensure_ascii=False, indent=0)

with open(os.path.join(OUT, "daily.json"), "w", encoding="utf-8") as f:
    json.dump(daily_out, f, ensure_ascii=False, indent=0)

print("done")

# ---- also emit per-crossing hourly series for the day-comparison tool ----
import re
def slugify(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

hourly_out = {}
for fname, label in NAMES.items():
    fpath = os.path.join(SRC, fname)
    df = load(fpath)
    h = hourly(df)
    h["period"] = np.where(h.index < CUTOFF, "vorher", "nachher")
    h["date"] = h.index.date.astype(str)
    h["hour"] = h.index.hour
    slug = slugify(label)
    series = [
        {"ts": ts.isoformat(), "date": str(ts.date()), "hour": int(ts.hour),
         "raum": round(float(row.raum), 2), "aussen": round(float(row.aussen), 2),
         "delta": round(float(row.delta), 2), "period": row.period}
        for ts, row in h.iterrows()
    ]
    fn = f"hourly_{slug}.json"
    with open(os.path.join(OUT, fn), "w", encoding="utf-8") as f:
        json.dump(series, f, ensure_ascii=False, indent=0)
    hourly_out[label] = fn
    print("wrote", fn, len(series), "rows")

with open(os.path.join(OUT, "hourly_index.json"), "w", encoding="utf-8") as f:
    json.dump(hourly_out, f, ensure_ascii=False, indent=0)
