import type { DSVRowString } from 'd3';
import type { HazardEvent } from './types';

interface PointEventColumns {
  time: string;
  value: string;
  description: string;
}

export function parsePointEvent(row: DSVRowString, columns: PointEventColumns): HazardEvent | null {
  const event: HazardEvent = {
    time: Date.parse(row[columns.time] ?? ''),
    lat: toNumber(row.lat),
    lon: toNumber(row.lon),
    value: toNumber(row[columns.value]),
    pct: toNumber(row.pct),
    description: row[columns.description] ?? '',
  };
  const required = [event.time, event.lat, event.lon, event.value, event.pct];
  return required.every(Number.isFinite) ? event : null;
}

function toNumber(text: string | undefined): number {
  return text === undefined || text.trim() === '' ? Number.NaN : Number(text);
}
