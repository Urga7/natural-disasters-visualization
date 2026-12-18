export type TimeRange = readonly [start: number, end: number];

export const DAY_MS = 86_400_000;

export function yearsToRange(firstYear: number, lastYear: number): TimeRange {
  return [Date.UTC(firstYear, 0, 1), Date.UTC(lastYear + 1, 0, 1)];
}

export function clampToRange(time: number, [start, end]: TimeRange): number {
  return Math.min(Math.max(time, start), end);
}
