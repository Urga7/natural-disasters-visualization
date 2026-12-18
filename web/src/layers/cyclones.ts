import type { DSVRowString } from 'd3';
import { loadCsv } from '../data/loadCsv';
import { byValue } from './animation';
import { trackLayerSettings } from './settings';
import { assembleTracks, type TrackPosition } from './tracks';
import type { HazardEvent, LayerDefinition } from './types';

const BASINS: Partial<Record<string, string>> = {
  NA: 'North Atlantic',
  EP: 'Eastern Pacific',
  WP: 'Western Pacific',
  NI: 'North Indian',
  SI: 'South Indian',
  SP: 'South Pacific',
  SA: 'South Atlantic',
};

/** IBTrACS codes the Saffir-Simpson scale; negative codes are weaker or not purely tropical systems. */
const CATEGORIES: Partial<Record<string, string>> = {
  '-2': 'subtropical storm',
  '-1': 'tropical depression',
  '0': 'tropical storm',
  '1': 'category 1',
  '2': 'category 2',
  '3': 'category 3',
  '4': 'category 4',
  '5': 'category 5',
};

interface Storm {
  id: string;
  description: string;
}

export const cyclones: LayerDefinition = {
  id: 'cyclones',
  label: 'Cyclones',
  color: '#38c6e8',
  load: loadCyclones,
  animation: {
    glyph: 'cyclone',
    // From a tropical depression (25 kt) to the strongest category 5 storms.
    intensity: byValue(25, 150),
    size: { min: 18, max: 64, exponent: 1 },
    appearSeconds: 0.3,
    visibleSeconds: 2,
    fadeSeconds: 1.5,
    traceOpacity: 0.12,
  },
  settings: trackLayerSettings('Max wind (kt)', 'Storm'),
  formatValue: (event) => `${Math.round(event.value)} kt`,
};

async function loadCyclones(): Promise<HazardEvent[]> {
  const [storms, positions] = await Promise.all([
    loadCsv('cyclones.csv', parseStorm),
    loadCsv('cyclone_tracks.csv', parsePosition),
  ]);
  const descriptions = new Map(storms.map((storm) => [storm.id, storm.description]));
  for (const { trackId, event } of positions) event.description = descriptions.get(trackId) ?? '';
  return assembleTracks(positions).flatMap((track) => [...track.points]);
}

function parseStorm(row: DSVRowString): Storm | null {
  if (!row.sid) return null;
  const name = row.name && row.name !== 'UNNAMED' ? titleCase(row.name) : 'Unnamed storm';
  const details = [BASINS[row.basin ?? ''], CATEGORIES[row.max_category ?? ''] ?? 'peak category unknown'];
  return { id: row.sid, description: `${name} (${row.season}), ${details.filter(Boolean).join(', ')}` };
}

/** Positions without a wind reading still draw the track; they count as calm for size and ranking. */
function parsePosition(row: DSVRowString): TrackPosition | null {
  const time = Date.parse(row.time ?? '');
  const lat = Number(row.lat);
  const lon = Number(row.lon);
  if (!row.sid || !Number.isFinite(time) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const wind = Number(row.wind_kt || Number.NaN);
  const pct = Number(row.pct || Number.NaN);
  return {
    trackId: row.sid,
    event: {
      time,
      lat,
      lon,
      value: Number.isFinite(wind) ? wind : 0,
      pct: Number.isFinite(pct) ? pct : 0,
      description: '',
    },
  };
}

function titleCase(name: string): string {
  return name.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
}
