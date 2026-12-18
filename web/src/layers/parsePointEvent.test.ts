import type { DSVRowString } from 'd3';
import { describe, expect, it } from 'vitest';
import { parsePointEvent } from './parsePointEvent';

const columns = { time: 'time', value: 'mag', description: 'place' };
const row = (overrides: Record<string, string> = {}) =>
  ({ time: '2011-03-11T05:46:24Z', lat: '38.297', lon: '142.373', mag: '9.1', pct: '1', place: 'Honshu', ...overrides }) as DSVRowString;

describe('parsePointEvent', () => {
  it('reads a complete row', () => {
    expect(parsePointEvent(row(), columns)).toEqual({
      time: Date.UTC(2011, 2, 11, 5, 46, 24),
      lat: 38.297,
      lon: 142.373,
      value: 9.1,
      pct: 1,
      description: 'Honshu',
    });
  });

  it('rejects rows with a missing coordinate instead of placing them at 0', () => {
    expect(parsePointEvent(row({ lat: '' }), columns)).toBeNull();
  });

  it('rejects rows with an unreadable time', () => {
    expect(parsePointEvent(row({ time: 'unknown' }), columns)).toBeNull();
  });
});
