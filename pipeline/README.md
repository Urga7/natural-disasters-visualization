# Data pipeline

Downloads the public datasets into `data/raw/` and writes the compact files the web app loads
into `data/processed/`.

## Running it

Requires Python 3.9 or newer. Use a virtual environment so the packages stay separate from your
global Python. On Windows, from the repository folder:

```powershell
py -m venv .venv
.venv\Scripts\activate
pip install -r pipeline\requirements.txt

python -m pipeline all                # download + process everything
```

On macOS or Linux, use `python3 -m venv .venv` and `source .venv/bin/activate`.

No accounts or keys are needed. Useful variants:

```powershell
python -m pipeline list                       # the sources
python -m pipeline all earthquakes tsunamis   # only some hazards
python -m pipeline download wildfires         # only download (resumes: finished files are skipped)
python -m pipeline process                    # rebuild data/processed from data/raw
python -m pipeline download --force           # download again
```

Wildfires are by far the largest download (about 1.8 GB, 26 yearly zips) and are handled last.
If anything is interrupted, run the same command again. Finished files are kept.

Settings such as the time window, the minimum earthquake magnitude and the fire grid size are in
`config.py`.

## Processed files

All times are UTC. Every hazard has a `pct` column: the event's percentile (0 to 1) within its
own hazard, used for marker size so that hazards with different units share one scale.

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

`manifest.json` is the contract with the web app. Keep it accurate when a source changes.

## Sources and quirks

| Hazard | Source | Notes |
|---|---|---|
| Earthquakes | [USGS FDSN event service](https://earthquake.usgs.gov/fdsnws/event/1/) | At most 20,000 events per query, so downloads go year by year. |
| Tsunamis | [NOAA HazEL API](https://www.ngdc.noaa.gov/hazel/view/swagger) | Was unavailable (HTTP 503) in December 2026 during NOAA's cloud migration; check [NCEI alerts](https://www.ncei.noaa.gov/alerts). |
| Cyclones | [IBTrACS v04r01](https://www.ncei.noaa.gov/products/international-best-track-archive) | Wind is the 1-minute US estimate where available, otherwise the regional agency's 10-minute wind, which reads lower. |
| Wildfires | [NASA FIRMS country archives](https://firms.modaps.eosdis.nasa.gov/country/) | Vegetation fires only, confidence ≥ 30, aggregated per 1° cell and month. |
| Floods | [DFO Global Flood Records](https://doi.org/10.5281/zenodo.19288170) | Each flood's outline is reduced to its area-weighted centroid. Release 0.9.0 ends in December 2023. |
| Temperature | [Berkeley Earth](https://berkeleyearth.org/data/) | Global annual mean. This series stopped being updated in 2025. |
