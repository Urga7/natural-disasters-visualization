from __future__ import annotations

from typing import Protocol

from . import cyclones, earthquakes, floods, temperature, tsunamis, wildfires


class Source(Protocol):
    NAME: str
    SOURCE: str

    def download_raw(self, force: bool = False) -> None: ...

    def process(self) -> dict: ...


_LARGEST_DOWNLOAD_LAST: tuple[Source, ...] = (temperature, earthquakes, tsunamis, cyclones, floods, wildfires)

SOURCES: dict[str, Source] = {source.NAME: source for source in _LARGEST_DOWNLOAD_LAST}
