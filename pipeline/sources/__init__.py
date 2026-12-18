"""One module per data source. Each has NAME, SOURCE, download_raw(force) and process()."""
from . import cyclones, earthquakes, floods, temperature, tsunamis, wildfires

# Wildfires last: by far the largest download.
SOURCES = {m.NAME: m for m in (temperature, earthquakes, tsunamis, cyclones, floods, wildfires)}
