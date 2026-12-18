"""Floods: DFO Flood Observatory, "Global Flood Records" (the former Global Active Archive of
Large Flood Events), published on Zenodo.

https://floodobservatory.colorado.edu/wiki/FloodRecords
https://doi.org/10.5281/zenodo.19288170 (always resolves to the latest version)

The GeoPackage holds one outline (multipolygon) of the affected area per flood. A GeoPackage
is an SQLite database, so it is read with Python's built-in sqlite3: no GIS libraries needed.
Each outline is reduced to its area-weighted centroid for the map.
"""
from __future__ import annotations

import sqlite3
import struct

import numpy as np
import pandas as pd

from ..common import in_window, percentile, rel, round_coords, span, update_manifest, write_csv
from ..config import PROCESSED, RAW
from ..http import download, get_json

NAME = "floods"
ZENODO_CONCEPT = "https://zenodo.org/api/records/19288170"   # redirects to the latest version
FALLBACK_URL = "https://zenodo.org/api/records/19288171/files/Global_Flood_Records.gpkg/content"
RAW_DIR = RAW / NAME
FILE = "Global_Flood_Records.gpkg"
SOURCE = "DFO - Flood Observatory, Global Flood Records, Zenodo, https://doi.org/10.5281/zenodo.19288170"


def download_raw(force: bool = False) -> None:
    url = FALLBACK_URL
    try:
        record = get_json(ZENODO_CONCEPT)
        gpkg = next(f for f in record["files"] if f["key"].endswith(".gpkg"))
        url = gpkg["links"]["self"]
        print(f"  Zenodo version {record.get('metadata', {}).get('version', '?')}: {gpkg['key']}")
    except Exception as e:  # the API is only used to find the newest version
        print(f"    could not look up the latest version ({e}); using the known one")
    download(url, RAW_DIR / FILE, force=force)


# --- GeoPackage geometry -> centroid ---------------------------------------------------------

_ENVELOPE_DOUBLES = {0: 0, 1: 4, 2: 6, 3: 6, 4: 8}


def _dims(gtype: int) -> int:
    return {0: 2, 1: 3, 2: 3, 3: 4}.get(gtype // 1000, 2)   # ISO WKB: Z, M, ZM


def _polygon(wkb: bytes, pos: int):
    """Parse one WKB Polygon at pos. Returns (list of Nx2 ring arrays, position after it)."""
    order = "<" if wkb[pos] == 1 else ">"
    dims = _dims(struct.unpack_from(order + "I", wkb, pos + 1)[0])
    (nrings,) = struct.unpack_from(order + "I", wkb, pos + 5)
    pos += 9
    rings = []
    for _ in range(nrings):
        (npts,) = struct.unpack_from(order + "I", wkb, pos)
        pos += 4
        pts = np.frombuffer(wkb, dtype=np.dtype("f8").newbyteorder(order), count=npts * dims, offset=pos)
        rings.append(pts.reshape(npts, dims)[:, :2])
        pos += npts * dims * 8
    return rings, pos


def _polygons(wkb: bytes, pos: int):
    """List of polygons (each a list of rings, outer ring first) in a WKB Polygon/MultiPolygon."""
    order = "<" if wkb[pos] == 1 else ">"
    base = struct.unpack_from(order + "I", wkb, pos + 1)[0] % 1000
    if base == 3:
        return [_polygon(wkb, pos)[0]]
    if base == 6:
        (n,) = struct.unpack_from(order + "I", wkb, pos + 5)
        pos += 9
        polys = []
        for _ in range(n):
            rings, pos = _polygon(wkb, pos)
            polys.append(rings)
        return polys
    return []


def _centroid(blob: bytes) -> tuple[float, float]:
    """Area-weighted centroid (lon, lat) of a GeoPackage polygon geometry; holes subtract."""
    if not blob or blob[:2] != b"GP":
        return (np.nan, np.nan)
    flags = blob[3]
    header = 8 + 8 * _ENVELOPE_DOUBLES.get((flags >> 1) & 7, 0)
    total_a = total_x = total_y = 0.0
    rings = [(i, pts) for poly in _polygons(blob, header) for i, pts in enumerate(poly)]
    for ring, pts in rings:
        x, y = pts[:, 0], pts[:, 1]
        x1, y1 = np.roll(x, -1), np.roll(y, -1)
        cross = x * y1 - x1 * y
        a = cross.sum() / 2
        if a == 0:
            continue
        cx = ((x + x1) * cross).sum() / (6 * a)
        cy = ((y + y1) * cross).sum() / (6 * a)
        sign = 1 if ring == 0 else -1   # outer ring adds, holes subtract
        total_a += sign * abs(a)
        total_x += sign * abs(a) * cx
        total_y += sign * abs(a) * cy
    if total_a == 0:
        return (np.nan, np.nan)
    return (total_x / total_a, total_y / total_a)


# --- processing ---------------------------------------------------------------------------

def process() -> dict:
    src = RAW_DIR / FILE
    if not src.exists():
        raise FileNotFoundError(f"{src} missing. Run the download step first.")
    con = sqlite3.connect(f"file:{src.as_posix()}?mode=ro", uri=True)
    try:
        table, geom_col = con.execute(
            "SELECT table_name, column_name FROM gpkg_geometry_columns LIMIT 1").fetchone()
        df = pd.read_sql_query(f'SELECT * FROM "{table}"', con)
    finally:
        con.close()

    centroids = [_centroid(b) for b in df[geom_col]]
    num = lambda c: pd.to_numeric(df.get(c), errors="coerce")
    began = pd.to_datetime(df["BeginDate"], errors="coerce", utc=True)
    ended = pd.to_datetime(df["EndDate"], errors="coerce", utc=True)
    area, severity = num("Area"), num("Severity")
    duration = num("Duration").fillna((ended - began).dt.days + 1)
    impact = num("FloodImpactIndex")
    # DFO's flood magnitude: log10(duration x severity x area). Fills any missing index.
    impact = impact.fillna(np.log10((duration * severity * area).where(lambda v: v > 0)))

    out = pd.DataFrame({
        "id": df["ReportNumber"],
        "began": began.dt.strftime("%Y-%m-%d"),
        "ended": ended.dt.strftime("%Y-%m-%d"),
        "lat": [c[1] for c in centroids],
        "lon": [c[0] for c in centroids],
        "area_km2": area.round(0).astype("Int64"),
        "duration_days": duration.round().astype("Int64"),
        "severity": severity,
        "impact_index": impact.round(2),
        "dead": num("NumberOfFatalities").round().astype("Int64"),
        "displaced": num("NumberOfDisplaced").round().astype("Int64"),
        "cause": df.get("MainCause"),
        "country": df.get("Country"),
    })
    out = out[began.notna() & in_window(began.dt.year)].dropna(subset=["lat", "lon"])
    out["pct"] = percentile(out["impact_index"])
    out = round_coords(out).sort_values("began")

    path = write_csv(out, PROCESSED / "floods.csv")
    entry = {
        "files": [rel(path)],
        "rows": len(out),
        "value": {"field": "impact_index", "unit": "DFO flood impact index, log10(duration x severity x area)"},
        "coverage": span(out["began"]),
        "source": SOURCE,
        "notes": "Point = area-weighted centroid of the affected-area outline. Release 0.9.0 ends in Dec 2023.",
    }
    update_manifest(NAME, entry)
    return entry
