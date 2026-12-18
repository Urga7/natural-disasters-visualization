"""Global temperature: Berkeley Earth Land + Ocean, annual summary.

https://berkeleyearth.org/data/
Anomalies are relative to the 1951-1980 average. Only the global annual series is needed
for the anomaly stripes on the timeline.
"""
from __future__ import annotations

import pandas as pd

from ..common import rel, update_manifest, write_csv
from ..config import END_YEAR, PROCESSED, RAW, START_YEAR
from ..http import download

NAME = "temperature"
FILE = "Land_and_Ocean_summary.txt"
URL = f"https://storage.googleapis.com/berkeley-earth-temperature/Global/{FILE}"
RAW_DIR = RAW / NAME
SOURCE = "Berkeley Earth, Global Land + Ocean temperature (Rohde & Hausfather 2020)"


def download_raw(force: bool = False) -> None:
    download(URL, RAW_DIR / FILE, force=force)


def process() -> dict:
    src = RAW_DIR / FILE
    if not src.exists():
        raise FileNotFoundError(f"{src} missing. Run the download step first.")
    rows = []
    for line in src.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line or line.startswith("%"):
            continue
        fields = line.split()
        try:
            year, anomaly, unc = int(fields[0]), float(fields[1]), float(fields[2])
        except (ValueError, IndexError):
            continue
        rows.append((year, anomaly, unc))
    # Each row: year, then annual anomaly and uncertainty using air temperature above sea
    # ice (the first of the two variants on the row), then five-year means.
    df = pd.DataFrame(rows, columns=["year", "anomaly_c", "uncertainty_c"]).drop_duplicates("year")
    full = df.copy()
    df = df[df["year"].between(START_YEAR, END_YEAR)]

    path = write_csv(df, PROCESSED / "temperature.csv")
    full_path = write_csv(full, PROCESSED / "temperature_1850.csv")
    entry = {
        "files": [rel(path), rel(full_path)],
        "rows": len(df),
        "value": {"field": "anomaly_c", "unit": "°C vs. 1951-1980 average"},
        "coverage": {"first": f"{df['year'].min()}-01-01", "last": f"{df['year'].max()}-12-31"},
        "source": SOURCE,
        "notes": "Global annual mean. temperature_1850.csv has the full record for context.",
    }
    update_manifest(NAME, entry)
    return entry
