"""Wildfires: NASA FIRMS, MODIS Collection 6.1 active fire detections (standard processing).

Yearly archives of country-level CSVs: https://firms.modaps.eosdis.nasa.gov/country/
About 1.8 GB compressed for 2000-2025. The zips are read directly (no unpacking) and
millions of detections are aggregated into monthly counts per grid cell, one file per year.
"""
from __future__ import annotations

import zipfile

import numpy as np
import pandas as pd
import requests

from ..common import rel, update_manifest, write_csv
from ..config import END_YEAR, FIRE_CELL_DEG, FIRE_MIN_CONFIDENCE, PROCESSED, RAW, START_YEAR
from ..http import download

NAME = "wildfires"
HOSTS = ["https://firms.modaps.eosdis.nasa.gov", "https://firms2.modaps.eosdis.nasa.gov"]
RAW_DIR = RAW / NAME
OUT_DIR = PROCESSED / NAME
SOURCE = ("NASA FIRMS, MODIS Collection 6.1 active fire detections (MCD14ML), "
          "https://doi.org/10.5067/FIRMS/MODIS/MCD14ML")
COLS = ["latitude", "longitude", "acq_date", "confidence", "frp", "type"]


def _zip_name(year: int) -> str:
    return f"modis_{year}_all_countries.zip"


def download_raw(force: bool = False) -> None:
    print("  Note: about 1.8 GB in total. Already downloaded years are skipped.")
    for year in range(START_YEAR, END_YEAR + 1):
        dest = RAW_DIR / _zip_name(year)
        last_error = None
        for host in HOSTS:
            try:
                download(f"{host}/data/country/modis/{year}/{_zip_name(year)}", dest, force=force)
                last_error = None
                break
            except requests.HTTPError as e:
                last_error = e
        if last_error is not None:
            raise last_error


def _aggregate_year(path) -> pd.DataFrame:
    parts = []
    with zipfile.ZipFile(path) as zf:
        for name in zf.namelist():
            if not name.lower().endswith(".csv"):
                continue
            with zf.open(name) as fh:
                df = pd.read_csv(fh, usecols=lambda c: c in COLS)
            if df.empty:
                continue
            if "type" in df:
                df = df[df["type"].fillna(0) == 0]          # 0 = presumed vegetation fire
            conf = pd.to_numeric(df["confidence"], errors="coerce")
            df = df[conf.fillna(0) >= FIRE_MIN_CONFIDENCE]
            if df.empty:
                continue
            cell = FIRE_CELL_DEG
            parts.append(pd.DataFrame({
                "month": df["acq_date"].astype(str).str.slice(0, 7),
                "lat": np.floor(df["latitude"] / cell) * cell + cell / 2,
                "lon": np.floor(df["longitude"] / cell) * cell + cell / 2,
                "frp": pd.to_numeric(df["frp"], errors="coerce"),
            }).groupby(["month", "lat", "lon"]).agg(count=("frp", "size"), frp_sum=("frp", "sum"),
                                                    frp_max=("frp", "max")).reset_index())
    if not parts:
        return pd.DataFrame(columns=["month", "lat", "lon", "count", "frp_sum", "frp_max"])
    # A cell on a border gets rows from several country files: merge them.
    return pd.concat(parts).groupby(["month", "lat", "lon"], as_index=False) \
             .agg(count=("count", "sum"), frp_sum=("frp_sum", "sum"), frp_max=("frp_max", "max"))


def process() -> dict:
    zips = sorted(RAW_DIR.glob("modis_*_all_countries.zip"))
    if not zips:
        raise FileNotFoundError(f"No zips in {RAW_DIR}. Run the download step first.")
    years, files, totals = [], [], []
    for z in zips:
        year = int(z.name.split("_")[1])
        if not START_YEAR <= year <= END_YEAR:
            continue
        print(f"    aggregating {z.name}")
        try:
            cells = _aggregate_year(z)
        except zipfile.BadZipFile:
            print(f"    {z.name} is damaged; skipped. Delete it and run the download step again.")
            continue
        cells = cells[cells["month"].str.startswith(str(year))]
        cells["frp_sum"] = cells["frp_sum"].round(1)
        cells["frp_max"] = cells["frp_max"].round(1)
        cells = cells.sort_values(["month", "lat", "lon"])
        files.append(write_csv(cells, OUT_DIR / f"{year}.csv"))
        totals.append(cells.groupby("month", as_index=False).agg(
            detections=("count", "sum"), frp_sum=("frp_sum", "sum"), cells=("count", "size")))
        years.append(year)

    if not totals:
        raise RuntimeError("No usable wildfire archives.")
    monthly = pd.concat(totals, ignore_index=True).sort_values("month")
    monthly["frp_sum"] = monthly["frp_sum"].round(1)
    files.append(write_csv(monthly, PROCESSED / "wildfires_monthly.csv"))

    # Percentile thresholds of cell counts over the whole period, so the web app can size
    # cells consistently across years without loading every file first.
    all_counts = pd.concat([pd.read_csv(f, usecols=["count"])["count"] for f in files[:-1]])
    quantiles = {str(q): float(all_counts.quantile(q)) for q in (0.5, 0.75, 0.9, 0.95, 0.99)}

    entry = {
        "files": [rel(p) for p in files],
        "years": years,
        "rows": int(monthly["cells"].sum()),
        "detections": int(monthly["detections"].sum()),
        "value": {"field": "count", "unit": "fire detections per cell per month",
                  "secondary": "frp_sum (MW)"},
        "cell_deg": FIRE_CELL_DEG,
        "count_quantiles": quantiles,
        "coverage": {"first": f"{monthly['month'].min()}-01", "last": f"{monthly['month'].max()}-01"},
        "source": SOURCE,
        "notes": (f"Vegetation fires only (type 0), confidence >= {FIRE_MIN_CONFIDENCE}. "
                  f"Monthly counts on a {FIRE_CELL_DEG} degree grid; lat/lon are cell centres."),
    }
    update_manifest(NAME, entry)
    return entry
