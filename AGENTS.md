# AGENTS.md

Conventions for everyone who writes code in this repository, people and coding agents alike.
Read [README.md](README.md) first for what the project is for.

## Code style

- **Write clean, self-documenting code.** Names of variables, functions, types and modules carry
  the meaning. If a piece of code needs explaining, first try a better name, a named constant or
  an extracted function.
- **Comment only where it is absolutely necessary**, to explain *why* something non-obvious is
  done: a quirk of a data source, a workaround, a performance trick, or the paper an encoding
  comes from. Never comment *what* the code does. Never leave commented-out code, decorative
  banners, or docstrings that repeat a signature.
- Keep functions and modules small, each with a single responsibility.
- Use named constants, not magic numbers.
- Remove dead code and unused imports. Keep changes focused on the task, and match the style of
  the file you are editing.

### TypeScript (`web/`)

- The compiler runs in strict mode. Don't use `any`. Use the non-null assertion `!` only for
  elements that are guaranteed to exist: those in `index.html`, or ones the same code has just
  rendered.
- Pure logic, such as encodings, binning and parsing, goes in plain functions with a unit test
  beside them (`*.test.ts`).
- Use D3 for scales, axes, brushing and projections. Draw hazards with WebGL: `src/map/hazardPainter.ts`
  draws glyphs through `eventRenderer.ts` and tracks through `trackRenderer.ts`, because there are
  hundreds of thousands of them and the globe redraws them every frame while it spins. Use 2D canvas for the basemap and overlay, and SVG for the timeline and other small,
  interactive graphics.
- Keep the shaders (`src/map/shaders.ts`, `trackShaders.ts`) in step with the CPU code that mirrors
  them: `globe.ts` projects points the same way as the vertex shaders, and `picking.ts` uses the
  same glyph sizes and line widths.
- Change state only through `store.update`. Components subscribe to the store and render from it.

### Python (`pipeline/`)

- Add type hints, use `pathlib`, and keep every setting in `config.py`.
- Write one module per data source, implementing the `Source` protocol in `sources/__init__.py`.
- Depend only on the standard library, `requests`, `pandas` and `numpy`. Don't add GIS libraries.

## Architecture rules

- **Only the pipeline touches raw data.** The web app reads `data/processed/` and nothing else.
  `data/processed/manifest.json` is the contract between the two.
- **Every hazard has the same event shape**: time, latitude, longitude, value and `pct`, the
  percentile within its own hazard.
- **Moving hazards are tracks.** Each recorded position is an event whose `track` links it to the
  others (`layers/tracks.ts`). Filters rank a whole track by its peak, counts and the histogram count
  a track once when it begins, and the density view counts it once per cell. The map draws any
  layer with tracks as lines plus a glyph where each hazard is now.
- **Each hazard configures its own animation** in its layer definition (`animation`: glyph,
  intensity scale, size, timing, trace opacity). Keep these settings there rather than in the
  renderer.
- **Settings are declared, not built by hand.** Each hazard lists its settings in its definition;
  the shared ones (value filter, glyph size, duration) come from `layers/settings.ts`. The
  generic panel in `ui/settingsPanel.ts` shows whatever is listed. A setting only one hazard needs
  is a control in that hazard's list plus the code that reads it with `numberSetting` or
  `rangeSetting`.
- **Filters apply everywhere.** Get the layers to draw or count from `visibleLayers(state, layers)`,
  which applies each layer's value filter, so the map, density cells, hover, histogram and counts
  always agree.
- **Both views use the same encodings.** The user study compares animation with interaction, so
  glyph, size, colour and data must be the same in both views. Only the way of exploring differs.
- **Use only public, official sources.** Data comes from official downloads or APIs, never from
  scraping. Every source is cited in the README.

## Adding a hazard layer

1. **Pipeline**: make sure `pipeline/sources/<hazard>.py` writes its processed file with `pct`
   and records the layer in the manifest.
2. **Layer definition**: add `web/src/layers/<hazard>.ts`, using `earthquakes.ts` as the model:
   id (the manifest key), label, colour, `load`, animation, settings and value formatter. Point
   hazards load with `loadCsv` and `parsePointEvent`; moving hazards build their events with
   `assembleTracks`, as `cyclones.ts` does. Start the animation from `CIRCLE_ANIMATION` in
   `layers/animation.ts`. It uses the `pct` percentile as intensity; use `byValue` instead when the
   value already has a meaningful scale. Start the settings from `pointLayerSettings` or
   `trackLayerSettings`, followed by any of the hazard's own.
3. **Registry**: add the definition to `web/src/layers/registry.ts`.
4. **New glyph**: for a new point glyph, add it to `Glyph` and to the fragment shader. If the
   hazard is neither points nor tracks (fire grid cells, flood areas), extend the map rendering
   for it.
5. **Colour**: pick a hue that stays apart from the other hazards' for colour-blind readers too;
   the density ramp is derived from it.

## Commands

| Where | Command | Does |
|---|---|---|
| repository root | `python -m pipeline all [hazard ...]` | Download and process data |
| `web/` | `npm install` | Install dependencies |
| `web/` | `npm run dev` | Development server at http://localhost:5173 |
| `web/` | `npm test` | Unit tests |
| `web/` | `npm run check` | Type check |
| `web/` | `npm run build` | Production build |

## Before finishing a change

- In `web/`, `npm run check` and `npm test` pass. For visible changes, look at the result in
  the browser.
- For pipeline changes, run `python -m pipeline process <hazard>` for every source you touched.
- Update the README files when behaviour, data or commands change.
