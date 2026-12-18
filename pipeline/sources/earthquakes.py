"""Earthquakes: USGS ANSS ComCat via the FDSN event web service.

https://earthquake.usgs.gov/fdsnws/event/1/
One query may return at most 20,000 events, so we download a year at a time and
fall back to monthly requests if a year is ever too large.
"""
from __future__ import annotations

import pandas as pd
import requests

from ..common import in_window, percentile, rel, round_coords, span, update_manifest, write_csv
from ..config import END_YEAR, EQ_MIN_MAGNITUDE, PROCESSED, RAW, START_YEAR
from ..http import download

NAME = "earthquakes"
URL = "https://earthquake.usgs.gov/fdsnws/event/1/query"
RAW_DIR = RAW / NAME
SOURCE = "U.S. Geological Survey, ANSS Comprehensive Earthquake Catalog (ComCat)"


def _params(start: str, end: str) -> dict:
    return {
        "format": "csv",
        "starttime": start,
        "endtime": end,
        "minmagnitude": EQ_MIN_MAGNITUDE,
        "eventtype": "earthquake",
        "orderby": "time-asc",
    }


def download_raw(force: bool = False) -> None:
    for year in range(START_YEAR, END_YEAR + 1):
        dest = RAW_DIR / f"{year}.csv"
        try:
            download(URL, dest, params=_params(f"{year}-01-01", f"{year + 1}-01-01"), force=force)
        except requests.HTTPError as e:
            # 400 = over the 20,000-event limit: split the year into months.
            if e.response is None or e.response.status_code != 400:
                raise
            print(f"    {year}: too many events for one request, downloading by month")
            for m in range(1, 13):
                start = f"{year}-{m:02d}-01"
                end = f"{year + 1}-01-01" if m == 12 else f"{year}-{m + 1:02d}-01"
                download(URL, RAW_DIR / f"{year}-{m:02d}.csv", params=_params(start, end), force=force)


def process() -> dict:
    files = sorted(RAW_DIR.glob("*.csv"))
    if not files:
        raise FileNotFoundError(f"No raw files in {RAW_DIR}. Run the download step first.")
    cols = ["time", "latitude", "longitude", "depth", "mag", "magType", "id", "place", "type"]
    frames = [pd.read_csv(f, usecols=lambda c: c in cols) for f in files if f.stat().st_size > 0]
    df = pd.concat(frames, ignore_index=True)

    if "type" in df:
        df = df[df["type"].fillna("earthquake") == "earthquake"]
    df = df.dropna(subset=["time", "latitude", "longitude", "mag"]).drop_duplicates("id")
    t = pd.to_datetime(df["time"], utc=True, errors="coerce", format="ISO8601")
    df = df[t.notna() & in_window(t.dt.year)].copy()
    t = t[df.index]

    out = pd.DataFrame({
        "id": df["id"],
        "time": t.dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "lat": df["latitude"],
        "lon": df["longitude"],
        "depth_km": df["depth"].round(1),
        "mag": df["mag"].round(2),
        "mag_type": df.get("magType"),
        "place": df.get("place"),
    })
    out["pct"] = percentile(out["mag"])
    out = round_coords(out).sort_values("time")

    path = write_csv(out, PROCESSED / "earthquakes.csv")
    entry = {
        "files": [rel(path)],
        "rows": len(out),
        "value": {"field": "mag", "unit": "magnitude"},
        "coverage": span(out["time"]),
        "source": SOURCE,
        "notes": f"Global events, magnitude >= {EQ_MIN_MAGNITUDE}.",
    }
    update_manifest(NAME, entry)
    return entry
