# Natural disasters visualization

Interaction and Information Design (IID) course project: Luka Mikić, Urban Gajšek, Sašo Patriot.

## Aim

Animated maps of natural disasters, such as NOAA's earthquake animations or NASA's hurricane
tracks, are popular and widely shared. Lab studies, however, found animation to be the weakest
way to *analyse* trends. Disaster data makes that question harder: it is dense, with hundreds of
thousands of earthquakes, and mixed, with every hazard measured in its own unit.

We build a world map of five natural hazards from 2000 to 2025 (earthquakes, tsunamis, tropical
cyclones, wildfires and floods), with global temperature anomalies on the timeline. We use it to
answer one question:

> Is an **animated timelapse** or an **interactive view** faster and more practical for
> analysing dense, global, multi-hazard event data?

## Background

**Robertson et al., "Effectiveness of Animation in Trend Visualization" (InfoVis 2008)** is our
main paper. It compared a Gapminder-style animation with two static views, traces and small
multiples, for both analysis and presentation. For analysis, animation was the slowest and least
accurate view, and small multiples were the most accurate. Animation was only faster when trends
were presented. The study used small, abstract bubble charts with 18 and 80 items.

**Albino, Moura Pires and Datia, "AA-Maps: Attenuation and Accumulation Maps" (IV 2017)** shows
place, time and attributes of spatio-temporal events together. From a chosen moment, past events
fade (attenuation) while their traces add up (accumulation). It is the encoding of our timelapse.

What we do differently from Robertson et al.:

- **Data**: dense geospatial events (thousands per year, five hazard types) instead of a few dozen
  abstract bubbles.
- **Comparison**: animation is compared with an *interactive* view, not with static views.
- **Measures**: practicality is measured as well as speed.

## What we build

1. **Animated timelapse** on a globe you can drag to spin and scroll to zoom: events appear and fade
   but leave a trace (AA-Maps). Each hazard has its own glyph and animation, which is set in its
   layer definition. Earthquakes appear as cracks that grow out from the epicentre. The crack's
   length, thickness and branching all grow with magnitude. Cyclones appear as spinning storms
   that travel along their tracks and draw them as they go; the track then fades to a trace, so
   the storm belts build up over the years. Northern storms turn counterclockwise and southern ones
   clockwise, and both the storm and its line grow with wind speed. Playback speed is any amount of
   days, weeks, months or years per second, and the globe zooms in to about 300 m per pixel.
2. **Interactive view**: the same data and the same encoding, explored by hand. You can toggle
   hazards, filter them by value, brush a time range and hover over events for details. Cyclones
   show as tracks; hovering one highlights it and shows the storm's name, peak wind and dates.
3. **Density view**: a static map of how many events fall into each area cell during the brushed
   time range. Cells are about equal in area (250 × 250 km by default), so cells near the poles
   aren't made to look sparse. The colour scale is logarithmic because a few cells on the plate
   boundaries hold hundreds of times more events than most. A cyclone counts once in every cell
   its track passes through. The colour ramp is in the hazard's own hue, or neutral when several
   hazards are shown together. Hovering shows a cell's count and its strongest event.
4. **Settings panel**: a collapsible panel over the map with a group per hazard. Each hazard
   lists its own settings. For earthquakes these are a magnitude range filter, the crack size,
   and how long a new crack stays at full strength before it fades. The density view adds its
   cell size.
5. **Shared timeline**: events per month, with global temperature anomaly stripes underneath.
   Each hazard is shown only for the period its data covers reliably.

## Evaluation

This will be a within-subject user study. Every participant uses both views, in random order, and
answers the same analysis questions in each, such as which hazard grew, where and when.

- **Speed**: time per task and the share of correct answers, as in Robertson et al.
- **Practicality**: the System Usability Scale (SUS), the number of replays or interactions a task
  needs, and which view participants prefer.

## Data

All data comes from official downloads or APIs. Nothing is scraped. `pipeline/` downloads it and
turns it into compact files in `data/processed/`; see [pipeline/README.md](pipeline/README.md).

| Hazard | Dataset | Provider |
|---|---|---|
| Earthquakes | ANSS Comprehensive Earthquake Catalog (ComCat), M ≥ 4.5 | USGS |
| Tsunamis | Global Historical Tsunami Database (HazEL API) | NOAA NCEI / WDS |
| Tropical cyclones | IBTrACS v04r01 | NOAA NCEI |
| Wildfires | FIRMS MODIS Collection 6.1 active fires | NASA |
| Floods | Global Flood Records v0.9.0 | DFO Flood Observatory, University of Colorado |
| Temperature | Global Land + Ocean annual anomalies | Berkeley Earth |

Known gaps:

- Floods end in December 2023.
- Temperature ends in 2024.
- Tornadoes are not included: dense records exist only for the US and Europe.
- The timeline stacks hazards into one histogram, so with earthquakes switched on, the few
  cyclones per month are barely visible.

## Status

- [x] Data pipeline for all six datasets. The tsunami download is waiting for NOAA's service to come back.
- [x] Walking skeleton of the web app with earthquakes: animated and interactive views, and the
  timeline with temperature stripes.
- [x] Interactive globe (drag to spin, scroll to zoom), WebGL rendering, per-hazard animations,
  and growing cracks for earthquakes.
- [x] Cyclones: storms moving along their tracks, filtered by peak wind, in all three views.
- [ ] Remaining layers: tsunamis, wildfires (grid cells), floods.
- [ ] Data coverage of each layer shown on the timeline.
- [ ] Study mode: task prompts, timing and interaction logging.
- [ ] User study and report.

## Getting started

Requires Node.js 22 or newer and a browser with WebGL 2, which every current browser has. The
processed data is committed, so the app runs without downloading anything:

```powershell
cd web
npm install
npm run dev            # http://localhost:5173
```

| Command (in `web/`) | Does |
|---|---|
| `npm run dev` | Development server with live reload |
| `npm test` | Unit tests |
| `npm run check` | Type check |
| `npm run build` | Production build in `web/dist` |

To download and process the data again (Python 3.9+, about 2 GB), see
[pipeline/README.md](pipeline/README.md).

## Repository layout

```
pipeline/          Python: downloads the datasets and writes data/processed/
data/raw/          downloads (not committed)
data/processed/    compact CSVs and manifest.json, served to the web app as-is
web/               Vite + TypeScript + D3 app
  src/data/        loading the manifest and CSVs
  src/layers/      one definition per hazard, its settings, and the registry of enabled layers
  src/density/     equal-area grid and per-cell counts for the density view
  src/map/         globe: projection, drag/zoom, basemap, WebGL event renderer and shaders, picking
  src/timeline/    histogram, temperature stripes, playhead and brush
  src/ui/          controls, settings panel, density legend and tooltip
  src/state/       application state
AGENTS.md          conventions for everyone writing code here, people and coding agents
```
