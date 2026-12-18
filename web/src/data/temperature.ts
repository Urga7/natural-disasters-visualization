import { csv } from 'd3';
import { dataUrl } from './dataFiles';

export interface AnnualAnomaly {
  year: number;
  anomaly: number;
}

export async function loadTemperature(): Promise<AnnualAnomaly[]> {
  try {
    return await csv(dataUrl('temperature.csv'), (row) => {
      const year = Number(row.year);
      const anomaly = Number(row.anomaly_c);
      return Number.isFinite(year) && Number.isFinite(anomaly) ? { year, anomaly } : null;
    });
  } catch {
    return [];
  }
}
