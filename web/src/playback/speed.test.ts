import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../time/timeRange';
import { dataMsPerSecond, isSpeedUnit, unitLabel } from './speed';

describe('dataMsPerSecond', () => {
  it('multiplies the amount by the length of the unit', () => {
    expect(dataMsPerSecond({ amount: 2, unit: 'weeks' })).toBe(14 * DAY_MS);
    expect(dataMsPerSecond({ amount: 0.5, unit: 'days' })).toBe(DAY_MS / 2);
  });

  it('makes twelve months as long as a year', () => {
    expect(dataMsPerSecond({ amount: 12, unit: 'months' })).toBeCloseTo(dataMsPerSecond({ amount: 1, unit: 'years' }));
  });
});

describe('unitLabel', () => {
  it('uses the singular only for exactly one', () => {
    expect(unitLabel('months', 1)).toBe('month');
    expect(unitLabel('months', 1.5)).toBe('months');
  });
});

describe('isSpeedUnit', () => {
  it('accepts only the listed units', () => {
    expect(isSpeedUnit('years')).toBe(true);
    expect(isSpeedUnit('hours')).toBe(false);
  });
});
