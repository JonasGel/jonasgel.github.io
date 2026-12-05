# Beachguard – Online-Ansicht

Live unter https://jonasgel.github.io/beachguard/ (Station direkt verlinken: `…/beachguard/#bg-neustadt-01`).

Reines HTML/CSS/JS ohne Build-Schritt und ohne externe Bibliotheken:

| Datei | Inhalt |
| --- | --- |
| `index.html`, `style.css`, `app.js` | Ansicht (mobil zuerst, Dunkelmodus, Diagramm als SVG) |
| `data/stations.json` | Liste der Stationen |
| `data/<id>.json` | Stammdaten, letzter Messpunkt und Verlauf einer Station |
| `tools/beispieldaten.py` | erzeugt die Beispieldaten (`python3 beachguard/tools/beispieldaten.py`) |

## Datenformat

Das Format ist mit der nRF9160-Firmware abgestimmt, die verbindliche Beschreibung liegt im
Repo [JonasGel/BeachGuard](https://github.com/JonasGel/BeachGuard) unter `docs/data-format.md`.

`data/stations.json`:

```json
{ "v": 1, "stations": [ { "id": "bg-neustadt-01", "name": "Neustadt in Holstein",
  "location": "Seebrücke Pelzerhaken", "lat": 54.0886, "lon": 10.8496 } ] }
```

`data/<id>.json`:

```json
{ "v": 1, "station": { …wie oben… }, "latest": { Messpunkt }, "history": [ Messpunkte, älteste zuerst ] }
```

Messpunkt (fehlende Werte weglassen oder `null`, Einheit steht im Feldnamen):

```json
{ "v": 1, "id": "bg-neustadt-01", "seq": 42, "ts": "2026-12-05T14:30:00Z",
  "water_temp_c": 6.4, "air_temp_c": 4.1, "air_rh_pct": 88, "uv_index": 0.4,
  "water_level_cm": 12, "wave_height_cm": 18,
  "battery_v": 3.92, "battery_pct": 81, "solar_v": 3.3, "solar_mw": null, "rssi_dbm": -97 }
```

`ts` ist ISO 8601 in UTC (Unix-Sekunden werden auch verstanden). Mit `"demo": true` zeigt die
Seite einen Hinweis „Beispieldaten“ und verschiebt die Zeitstempel auf „jetzt“.

## Echte Daten anbinden

* **Dateien ersetzen:** Die Bridge aus dem BeachGuard-Repo (`bridge/`, holt die Messwerte aus
  nRF Cloud) schreibt dieselben Dateien nach `beachguard/data/`, z. B. per GitHub-Actions-Cron.
  Das `"demo"`-Feld fällt dann weg.
* **API statt Dateien:** `CONFIG.dataBase` in `app.js` auf eine URL setzen, die
  `stations.json` und `<id>.json` ausliefert (CORS erlauben). Zum Testen geht auch
  `…/beachguard/?data=https://example.org/api/`.

Die Seite lädt alle 5 Minuten neu und markiert Werte älter als 90 Minuten als veraltet.
