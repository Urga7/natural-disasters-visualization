import { DAY_MS } from '../time/timeRange';

export const SPEED_UNITS = {
  days: { one: 'day', many: 'days', ms: DAY_MS },
  weeks: { one: 'week', many: 'weeks', ms: 7 * DAY_MS },
  months: { one: 'month', many: 'months', ms: (365.25 / 12) * DAY_MS },
  years: { one: 'year', many: 'years', ms: 365.25 * DAY_MS },
} as const;

export type SpeedUnit = keyof typeof SPEED_UNITS;

/** Playback speed as "amount units of data per second on screen". */
export interface PlaybackSpeed {
  amount: number;
  unit: SpeedUnit;
}

export const DEFAULT_SPEED: PlaybackSpeed = { amount: 3, unit: 'months' };

export function dataMsPerSecond({ amount, unit }: PlaybackSpeed): number {
  return amount * SPEED_UNITS[unit].ms;
}

export function unitLabel(unit: SpeedUnit, amount: number): string {
  return amount === 1 ? SPEED_UNITS[unit].one : SPEED_UNITS[unit].many;
}

export function isSpeedUnit(value: string): value is SpeedUnit {
  return Object.hasOwn(SPEED_UNITS, value);
}
