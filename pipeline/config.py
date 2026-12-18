"""Shared settings for the data pipeline.

Change values here rather than in the source modules, so every hazard uses
the same time window and folders.
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RAW = DATA / "raw"              # downloaded files, never committed
PROCESSED = DATA / "processed"  # compact files the web app loads

# Common analysis window (inclusive). 2000 is the first year every layer has data.
START_YEAR = 2000
END_YEAR = 2025

# Earthquakes: USGS ComCat lower magnitude bound (global catalogue is consistent from 4.5).
EQ_MIN_MAGNITUDE = 4.5

# Tsunamis: NOAA event validity (4 definite, 3 probable, 2 questionable, 1 very doubtful,
# 0 seiche / meteotsunami, -1 erroneous). Keep probable and definite.
TSUNAMI_MIN_VALIDITY = 3

# Wildfires: MODIS detection confidence (0-100) and the size of the grid cell
# detections are aggregated into, in degrees. Output is monthly, one file per year.
FIRE_MIN_CONFIDENCE = 30
FIRE_CELL_DEG = 1.0

# Decimal places kept for coordinates in processed files (3 ≈ 100 m).
COORD_DECIMALS = 3

USER_AGENT = (
    "natural-disasters-visualization/0.1 (university course project; "
    "https://github.com/Urga7/natural-disasters-visualization)"
)
