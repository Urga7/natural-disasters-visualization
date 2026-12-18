# Natural disasters visualization

Interaction and Information Design (IID) course project: Luka Mikić, Urban Gajšek, Sašo Patriot.

A world map of five natural hazards from 2000 to 2025 (earthquakes, tsunamis, tropical
cyclones, wildfires, floods) with global temperature anomalies on the timeline. The same
data is shown in two ways, an animated timelapse (events fade but leave a trace, after
AA-Maps) and an interactive view (filter, brush a time range, hover). A user study compares
the two for speed and practicality of analysis, following Robertson et al. (2008).

## Repository layout

```
pipeline/          Python: downloads the public datasets and turns them into compact files
  sources/         one module per dataset
data/raw/          downloaded originals (not committed, ~2 GB)
data/processed/    files the web app loads, plus manifest.json describing them
```

The web app (D3.js) comes next and will read only `data/processed/`.

## Getting the data

Requires Python 3.9 or newer. On Windows, from the repository folder:

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r pipeline\requirements.txt

python -m pipeline all                # download + process everything
```

On macOS or Linux use `python3 -m venv .venv` and `source .venv/bin/activate`.

Everything is downloaded by the code. No accounts or keys are needed. Useful variants:

```powershell
python -m pipeline list                       # the sources
python -m pipeline all earthquakes tsunamis   # only some hazards
python -m pipeline download wildfires         # only download (resumes: finished files are skipped)
python -m pipeline process                    # rebuild data/processed from data/raw
python -m pipeline download --force           # download again
```

Wildfires are by far the largest download (about 1.8 GB, 26 yearly zips) and are handled
last. If anything is interrupted, run the same command again. Finished files are kept.

## Processed files

All times are UTC. Every hazard has a `pct` column: the event's percentile (0 to 1) within
its own hazard, used for marker size so that hazards with different units share one scale.

| File | One row per | Main value |
|---|---|---|
| `earthquakes.csv` | earthquake, M ≥ 4.5 | `mag` |
| `tsunamis.csv` | tsunami source event | `max_water_height_m` |
| `tsunami_runups.csv` | place where a tsunami was observed | `height_m` |
| `cyclones.csv` | storm | `max_wind_kt` |
| `cyclone_tracks.csv` | 6-hourly track point | `wind_kt` |
| `wildfires/<year>.csv` | 1° grid cell per month | `count` (detections), `frp_sum` (MW) |
| `wildfires_monthly.csv` | month (global totals) | `detections` |
| `floods.csv` | flood event (centre of the affected area) | `impact_index` |
| `temperature.csv` | year | `anomaly_c` (°C vs. 1951-1980) |
| `manifest.json` | layer | files, row counts, units, period covered, source |

Settings such as the time window, minimum earthquake magnitude and fire grid size are in
`pipeline/config.py`.

## Data sources

| Hazard | Dataset | Provider |
|---|---|---|
| Earthquakes | ANSS Comprehensive Earthquake Catalog (ComCat), FDSN event service | USGS |
| Tsunamis | Global Historical Tsunami Database, HazEL API | NOAA NCEI / WDS |
| Cyclones | IBTrACS v04r01, since-1980 CSV | NOAA NCEI |
| Wildfires | FIRMS MODIS Collection 6.1 active fires, yearly country archives | NASA FIRMS |
| Floods | Global Flood Records v0.9.0 (formerly the Global Active Archive of Large Flood Events), Zenodo | DFO Flood Observatory, University of Colorado |
| Temperature | Global Land + Ocean, annual summary | Berkeley Earth |

All are public domain or openly licensed. Cite each provider in the report.

## Known gaps

- **Floods end in December 2023**: the latest DFO release (0.9.0, March 2026) covers 1985-2023.
- **Temperature may end in 2024**: Berkeley Earth stopped updating this series in 2025.
- **Tornadoes are not included**: dense records exist only for the US and Europe.
- **Cyclone wind speeds**: these are 1-minute sustained winds (US agencies) where available.
  Elsewhere they fall back to the regional agency's 10-minute winds, which read lower.
