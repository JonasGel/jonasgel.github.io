# Thermoshield-Wirkung an Bahnübergängen

Interaktives Dashboard zur Auswertung der Innen-/Außentemperatur-Messreihen von 7
Bahnübergängen, um den Effekt des Thermoshield-Farbauftrags auf die Aufheizung der
Gehäuse zu quantifizieren.

**Live:** https://jonasgel.github.io/bu-analyse/

## Kernmetrik

ΔT = Raumtemperatur (Gehäuse-Innentemperatur, Spalte `Temperatur` in den Rohdaten) −
Außentemperatur. Ein kleineres ΔT bei gleicher Außentemperatur bedeutet: der Anstrich
reflektiert Sonneneinstrahlung wirksamer und das Gehäuse heizt sich weniger zusätzlich auf.

Anstrich-Zeitpunkt (für alle 7 BÜ einheitlich angenommen): Woche um den **20.05.2026**.
Alles davor gilt als "vorher", alles danach als "nachher".

## Darstellung

1. **Übersicht** – Kachel je Bahnübergang mit dem gewichteten Gesamteffekt (°C-Reduktion
   des ΔT bei Außentemperaturen ≥ 20 °C).
2. **Bin-Vergleich** je BÜ – mittleres ΔT vorher vs. nachher, gruppiert nach
   Außentemperatur in 2 °C-Bins (nur Stunden 10–18 Uhr, stärkste Sonneneinstrahlung),
   inkl. Tabelle mit Stichprobengrößen.
3. **Zeitreihe** je BÜ – tägliches Delta-Maximum über den gesamten Messzeitraum, mit
   Markierung des Anstrich-Zeitpunkts.
4. **Tag-Vergleich** je BÜ – Datum nach dem Anstrich wählen; das Dashboard sucht
   automatisch den Tag vor dem Anstrich mit der ähnlichsten mittleren Außentemperatur
   und stellt beide Tagesverläufe (ΔT je Stunde) gegenüber.

## Daten

Rohdaten liegen als `.xlsx` im Ordner `BÜ-Daten/` (nicht Teil dieses Verzeichnisses,
liegen eine Ebene höher im Repo). Relevante Spalten: `Zeitstempel`, `Temperatur`
(Raumtemperatur), `Außentemperatur`. Datei = Bahnübergang.

Aufbereitete Daten in diesem Ordner:

- `summary.json` – Bin-Vergleich und Gesamteffekt je Bahnübergang
- `daily.json` – Tagesaggregate (Mittel/Max Raum-/Außentemperatur, Delta) je Bahnübergang
- `hourly_*.json` + `hourly_index.json` – stündliche Rohreihen je Bahnübergang, für den
  Tag-Vergleich

`index.html` lädt diese JSON-Dateien per `fetch()` – muss also über einen Webserver
(z. B. GitHub Pages) ausgeliefert werden, nicht per `file://` geöffnet werden.

## Daten neu aufbereiten

Bei neuen/aktualisierten `.xlsx`-Dateien in `BÜ-Daten/`:

```bash
pip install pandas openpyxl
python3 bu-analyse/scripts/process.py
```

Das Skript liest alle `.xlsx` aus `BÜ-Daten/` und schreibt die JSON-Dateien in
`bu-analyse/` neu. Cutoff-Datum ist im Skript als `CUTOFF` hinterlegt.

## Methodik-Details

Siehe Fußzeile des Dashboards (`index.html`) für die vollständige Methodikbeschreibung.
Kurzfassung: Um saisonale Effekte herauszurechnen, wird der Vergleich innerhalb von
2 °C-Bins der Außentemperatur durchgeführt (nicht kalendarisch), jeweils nur für Stunden
10–18 Uhr. Bins mit weniger als 15 Messwerten pro Periode werden ausgeblendet. Der
Gesamteffekt je BÜ ist der stichprobengewichtete Mittelwert des Bin-Effekts ab 20 °C
Außentemperatur.
