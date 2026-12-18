import type { TimeRange } from '../time/timeRange';

export interface MonthBin {
  start: number;
  end: number;
  count: number;
}

export function monthlyCounts(times: ArrayLike<number>, [start, end]: TimeRange): MonthBin[] {
  const first = new Date(start);
  const firstYear = first.getUTCFullYear();
  const firstMonth = first.getUTCMonth();
  const monthIndex = (time: number) => {
    const date = new Date(time);
    return (date.getUTCFullYear() - firstYear) * 12 + date.getUTCMonth() - firstMonth;
  };

  const bins: MonthBin[] = [];
  for (let month = 0; Date.UTC(firstYear, firstMonth + month, 1) < end; month++) {
    bins.push({
      start: Date.UTC(firstYear, firstMonth + month, 1),
      end: Date.UTC(firstYear, firstMonth + month + 1, 1),
      count: 0,
    });
  }
  for (let i = 0; i < times.length; i++) {
    const time = times[i];
    if (time < start || time >= end) continue;
    bins[monthIndex(time)].count++;
  }
  return bins;
}
