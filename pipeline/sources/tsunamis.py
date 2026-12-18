"""Tsunamis: NOAA NCEI / WDS Global Historical Tsunami Database, via the HazEL REST API.

https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis/events
Two tables: source events (where the tsunami started) and runups (coastal places
where its waves were observed, often many per event).
"""
from __future__ import annotations

import json
import time

import pandas as pd
import requests

from ..common import in_window, percentile, rel, round_coords, span, update_manifest, write_csv
from ..config import END_YEAR, PROCESSED, RAW, START_YEAR, TSUNAMI_MIN_VALIDITY
from ..http import get_json, write_json

NAME = "tsunamis"
API = "https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/tsunamis"
RAW_DIR = RAW / NAME
SOURCE = "NOAA National Centers for Environmental Information (NCEI/WDS), Global Historical Tsunami Database"

CAUSES = {
    0: "unknown", 1: "earthquake", 2: "questionable earthquake", 3: "earthquake and landslide",
    4: "volcano and earthquake", 5: "volcano, earthquake and landslide", 6: "volcano",
    7: "volcano and landslide", 8: "landslide", 9: "meteorological", 10: "explosion",
    11: "astronomical tide",
}


UNAVAILABLE = ("NOAA's HazEL service is not responding right now (HTTP {code}). This is on NOAA's side; "
               "run `python -m pipeline all tsunamis` again later.")


def _fetch_all(endpoint: str, filters: dict, force: bool) -> None:
    dest = RAW_DIR / f"{endpoint}.json"
    if dest.exists() and not force:
        print(f"  = {dest.name} already downloaded")
        return
    items, page = [], 1
    while True:
        try:
            data = get_json(f"{API}/{endpoint}", params={**filters, "itemsPerPage": 200, "page": page})
        except requests.HTTPError as e:
            code = e.response.status_code if e.response is not None else "?"
            if code in (502, 503, 504):
                raise RuntimeError(UNAVAILABLE.format(code=code)) from e
            raise
        batch = data.get("items", [])
        items.extend(batch)
        total_pages = int(data.get("totalPages") or 1)
        print(f"    {endpoint}: page {page}/{total_pages} ({len(items)} records)")
        if page >= total_pages or not batch:
            break
        page += 1
        time.sleep(0.5)  # be gentle with the API
    write_json(items, dest)
    print(f"  + {dest.name} ({len(items)} records)")


def download_raw(force: bool = False) -> None:
    _fetch_all("events", {"minYear": START_YEAR, "maxYear": END_YEAR}, force)
    # The runups endpoint has no minYear/maxYear; it filters by the year of the source event.
    _fetch_all("runups", {"sourceMinYear": START_YEAR, "sourceMaxYear": END_YEAR}, force)


def _times(df: pd.DataFrame) -> pd.Series:
    parts = pd.DataFrame({
        "year": df["year"],
        "month": df.get("month", pd.Series(1, index=df.index)).fillna(1),
        "day": df.get("day", pd.Series(1, index=df.index)).fillna(1),
        "hour": df.get("hour", pd.Series(0, index=df.index)).fillna(0),
        "minute": df.get("minute", pd.Series(0, index=df.index)).fillna(0),
    }).astype(int)
    return pd.to_datetime(parts, utc=True, errors="coerce")


def _first(df: pd.DataFrame, *names: str) -> str | None:
    return next((n for n in names if n in df.columns), None)


def process() -> dict:
    ev_path, ru_path = RAW_DIR / "events.json", RAW_DIR / "runups.json"
    if not ev_path.exists():
        raise FileNotFoundError(f"{ev_path} missing. Run the download step first.")
    ev = pd.DataFrame(json.loads(ev_path.read_text(encoding="utf-8")))

    if "eventValidity" in ev:
        ev = ev[ev["eventValidity"].fillna(-1) >= TSUNAMI_MIN_VALIDITY]
    ev = ev.dropna(subset=["year", "latitude", "longitude"]).copy()
    ev["t"] = _times(ev)
    ev = ev[ev["t"].notna() & in_window(ev["t"].dt.year)]

    events = pd.DataFrame({
        "id": ev["id"].astype(int),
        "time": ev["t"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "lat": ev["latitude"],
        "lon": ev["longitude"],
        "max_water_height_m": ev.get("maxWaterHeight"),
        "eq_mag": ev.get("eqMagnitude"),
        "cause": ev.get("causeCode").map(CAUSES) if "causeCode" in ev else None,
        "country": ev.get("country"),
        "location": ev.get("locationName"),
        "num_runups": ev.get("numRunups"),
        "deaths": ev.get("deaths"),
    })
    for c in ("num_runups", "deaths"):
        events[c] = pd.to_numeric(events[c], errors="coerce").astype("Int64")
    events["pct"] = percentile(events["max_water_height_m"])
    events = round_coords(events).sort_values("time")
    files = [write_csv(events, PROCESSED / "tsunamis.csv")]

    runup_rows = 0
    if ru_path.exists():
        ru = pd.DataFrame(json.loads(ru_path.read_text(encoding="utf-8")))
        id_col = _first(ru, "tsunamiEventId", "tsunamiId", "eventId")
        h_col = _first(ru, "runupHt", "maxWaterHeight", "runupHeight")
        if id_col is None:
            print(f"    runups: no event-id field found (fields: {', '.join(ru.columns)}); skipped")
        else:
            ru = ru[ru[id_col].isin(events["id"])].dropna(subset=["latitude", "longitude"]).copy()
            ru["t"] = _times(ru) if "year" in ru else pd.NaT
            runups = pd.DataFrame({
                "event_id": ru[id_col].astype(int),
                "time": ru["t"].dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
                "lat": ru["latitude"],
                "lon": ru["longitude"],
                "height_m": ru[h_col] if h_col else None,
                "country": ru.get("country"),
                "location": ru.get("locationName"),
            })
            runups = round_coords(runups).sort_values(["event_id", "time"])
            files.append(write_csv(runups, PROCESSED / "tsunami_runups.csv"))
            runup_rows = len(runups)

    entry = {
        "files": [rel(p) for p in files],
        "rows": len(events),
        "runup_rows": runup_rows,
        "value": {"field": "max_water_height_m", "unit": "m"},
        "coverage": span(events["time"]),
        "source": SOURCE,
        "notes": f"Events with validity >= {TSUNAMI_MIN_VALIDITY} (probable or definite).",
    }
    update_manifest(NAME, entry)
    return entry
