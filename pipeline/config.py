from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RAW = DATA / "raw"
PROCESSED = DATA / "processed"

# Inclusive. 2000 is the first year every layer has data.
START_YEAR = 2000
END_YEAR = 2025

# The global catalogue is only complete from magnitude 4.5.
EQ_MIN_MAGNITUDE = 4.5

# NOAA validity codes: 4 definite, 3 probable, 2 questionable, 1 very doubtful, 0 seiche, -1 erroneous.
TSUNAMI_MIN_VALIDITY = 3

FIRE_MIN_CONFIDENCE = 30
FIRE_CELL_DEG = 1.0

COORD_DECIMALS = 3

USER_AGENT = (
    "natural-disasters-visualization/0.1 (university course project; "
    "https://github.com/Urga7/natural-disasters-visualization)"
)
