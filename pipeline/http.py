"""Small download helpers: retries, progress output, resumable by skipping existing files."""
from __future__ import annotations

import json
import time
from pathlib import Path

import requests

from .config import USER_AGENT

SESSION = requests.Session()
SESSION.headers["User-Agent"] = USER_AGENT

_RETRY_STATUS = {429, 500, 502, 503, 504}


def _mb(n: int) -> str:
    return f"{n / 1_048_576:.1f} MB"


def download(url: str, dest: Path, *, params: dict | None = None, force: bool = False,
             timeout: int = 120, retries: int = 4) -> Path:
    """Stream url to dest. Skips the download if dest exists (unless force).

    Writes to dest.part first so an interrupted download never looks complete.
    Raises requests.HTTPError for client errors (4xx) so callers can react.
    """
    if dest.exists() and not force:
        print(f"  = {dest.name} already downloaded ({_mb(dest.stat().st_size)})")
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".part")

    for attempt in range(1, retries + 1):
        try:
            with SESSION.get(url, params=params, stream=True, timeout=timeout) as r:
                if r.status_code in _RETRY_STATUS and attempt < retries:
                    raise requests.ConnectionError(f"HTTP {r.status_code}")
                r.raise_for_status()
                total = int(r.headers.get("Content-Length") or 0)
                done, next_report = 0, 25 * 1_048_576
                with open(tmp, "wb") as f:
                    for chunk in r.iter_content(chunk_size=1 << 20):
                        f.write(chunk)
                        done += len(chunk)
                        if done >= next_report:
                            of = f" / {_mb(total)}" if total else ""
                            print(f"    {dest.name}: {_mb(done)}{of}", flush=True)
                            next_report += 25 * 1_048_576
            tmp.replace(dest)
            print(f"  + {dest.name} ({_mb(dest.stat().st_size)})")
            return dest
        except (requests.ConnectionError, requests.Timeout, requests.exceptions.ChunkedEncodingError) as e:
            if attempt == retries:
                raise
            wait = 2 ** attempt
            print(f"    {dest.name}: {e}; retrying in {wait}s ({attempt}/{retries - 1})")
            time.sleep(wait)
    raise RuntimeError("unreachable")


def get_json(url: str, *, params: dict | None = None, timeout: int = 60, retries: int = 6) -> dict:
    for attempt in range(1, retries + 1):
        try:
            r = SESSION.get(url, params=params, timeout=timeout)
            if r.status_code in _RETRY_STATUS and attempt < retries:
                raise requests.ConnectionError(f"HTTP {r.status_code}")
            r.raise_for_status()
            return r.json()
        except (requests.ConnectionError, requests.Timeout) as e:
            if attempt == retries:
                raise
            wait = 2 ** attempt
            print(f"    {e}; retrying in {wait}s")
            time.sleep(wait)
    raise RuntimeError("unreachable")


def write_json(obj, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".part")
    tmp.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    tmp.replace(dest)
