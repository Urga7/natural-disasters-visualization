"""Tropical cyclones: NOAA NCEI IBTrACS v04r01, "since 1980" subset (CSV).

https://www.ncei.noaa.gov/products/international-best-track-archive
The CSV has a second header row with units, uses a single space for missing values,
and uses "NA" as the code for the North Atlantic basin (so it must not be read as missing).
"""
from __future__ import annotations

import pandas as pd

from ..common import in_window, percentile, rel, round_coords, span, update_manifest, write_csv
from ..config import PROCESSED, RAW
from ..http import download

NAME = "cyclones"
FILE = "ibtracs.since1980.list.v04r01.csv"
URL = ("https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/"
       f"v04r01/access/csv/{FILE}")
RAW_DIR = RAW / NAME
SOURCE = "NOAA NCEI, International Best Track Archive for Climate Stewardship (IBTrACS) v04r01"

COLS = ["SID", "SEASON", "BASIN", "NAME", "ISO_TIME", "NATURE", "LAT", "LON",
        "WMO_WIND", "WMO_PRES", "TRACK_TYPE", "USA_WIND", "USA_PRES", "USA_SSHS"]


def download_raw(force: bool = False) -> None:
    download(URL, RAW_DIR / FILE, force=force)


def process() -> dict:
    src = RAW_DIR / FILE
    if not src.exists():
        raise FileNotFoundError(f"{src} missing. Run the download step first.")
    df = pd.read_csv(src, skiprows=[1], usecols=lambda c: c in COLS, keep_default_na=False,
                     na_values=[" ", ""], low_memory=False)

    df = df[df["TRACK_TYPE"] == "main"].copy()
    t = pd.to_datetime(df["ISO_TIME"], utc=True, errors="coerce")
    # Keep the 6-hourly synoptic points; the 3-hourly ones in between are interpolated.
    keep = t.notna() & in_window(t.dt.year) & t.dt.hour.isin([0, 6, 12, 18]) & (t.dt.minute == 0)
    df, t = df[keep].copy(), t[keep]

    for c in ["LAT", "LON", "WMO_WIND", "WMO_PRES", "USA_WIND", "USA_PRES", "USA_SSHS"]:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    # USA_WIND is a 1-minute sustained wind for every basin; other agencies average over
    # 10 minutes, so WMO_WIND is only a fallback where no US estimate exists.
    wind = df["USA_WIND"].fillna(df["WMO_WIND"])
    pres = df["USA_PRES"].fillna(df["WMO_PRES"])

    points = pd.DataFrame({
        "sid": df["SID"],
        "time": t.dt.strftime("%Y-%m-%dT%H:%MZ"),
        "lat": df["LAT"],
        "lon": df["LON"],
        "wind_kt": wind,
        "pressure_mb": pres,
        "category": df["USA_SSHS"],   # Saffir-Simpson: -5..-1 below hurricane, 1..5 hurricane
        "nature": df["NATURE"],
    })
    points["category"] = points["category"].astype("Int64")
    points = round_coords(points)
    points["pct"] = percentile(points["wind_kt"])
    points = points.sort_values(["sid", "time"])

    g = points.assign(name=df["NAME"].values, basin=df["BASIN"].values, season=df["SEASON"].values) \
              .groupby("sid", sort=False)
    storms = pd.DataFrame({
        "sid": g.size().index,
        "name": g["name"].first().values,
        "season": g["season"].first().values,
        "basin": g["basin"].first().values,
        "start": g["time"].min().values,
        "end": g["time"].max().values,
        "max_wind_kt": g["wind_kt"].max().values,
        "min_pressure_mb": g["pressure_mb"].min().values,
        "max_category": g["category"].max().values,
        "points": g.size().values,
    })
    storms["pct"] = percentile(storms["max_wind_kt"])
    storms = storms.sort_values("start")

    files = [write_csv(storms, PROCESSED / "cyclones.csv"),
             write_csv(points, PROCESSED / "cyclone_tracks.csv")]
    entry = {
        "files": [rel(p) for p in files],
        "rows": len(storms),
        "track_points": len(points),
        "value": {"field": "max_wind_kt", "unit": "kt (1-min sustained where available)"},
        "coverage": span(points["time"]),
        "source": SOURCE,
        "notes": "Main tracks only, 6-hourly points. Wind = USA_WIND, falling back to WMO_WIND.",
    }
    update_manifest(NAME, entry)
    return entry
