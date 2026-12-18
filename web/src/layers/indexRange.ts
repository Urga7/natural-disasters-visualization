import { bisectLeft } from 'd3';
import type { TimeRange } from '../time/timeRange';

export function indexRange(sortedTimes: Float64Array, [start, end]: TimeRange): [from: number, to: number] {
  return [bisectLeft(sortedTimes, start), bisectLeft(sortedTimes, end)];
}

export function countInRange(sortedTimes: Float64Array, range: TimeRange): number {
  const [from, to] = indexRange(sortedTimes, range);
  return to - from;
}
