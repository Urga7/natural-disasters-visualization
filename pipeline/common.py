"""Helpers shared by the processing steps."""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from .config import COORD_DECIMALS, END_YEAR, PROCESSED, START_YEAR


def percentile(values: pd.Series) -> pd.Series:
    """Rank of each value within its own hazard, 0-1. This is what the map sizes by,
    so a top-5% earthquake and a top-5% cyclone get the same size."""
    return values.rank(pct=True, method="average").round(4)


def in_window(years: pd.Series) -> pd.Series:
    return years.between(START_YEAR, END_YEAR)


def round_coords(df: pd.DataFrame, cols=("lat", "lon")) -> pd.DataFrame:
    for c in cols:
        df[c] = df[c].astype(float).round(COORD_DECIMALS)
    return df


def write_csv(df: pd.DataFrame, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(path, index=False, lineterminator="\n")
    return path


def rel(path: Path) -> str:
    return path.relative_to(PROCESSED).as_posix()


def update_manifest(hazard: str, entry: dict) -> None:
    """Record what was produced for one hazard in data/processed/manifest.json.

    The web app reads this to know which files exist, their units and the period
    each layer covers (so a layer is only drawn where its data is reliable)."""
    path = PROCESSED / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    manifest.setdefault("window", {})
    manifest["window"] = {"start": START_YEAR, "end": END_YEAR}
    manifest.setdefault("layers", {})[hazard] = entry
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def span(dates: pd.Series) -> dict:
    d = pd.to_datetime(dates, utc=True, errors="coerce").dropna()
    if d.empty:
        return {"first": None, "last": None}
    return {"first": d.min().strftime("%Y-%m-%d"), "last": d.max().strftime("%Y-%m-%d")}
