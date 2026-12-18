import { csv, type DSVRowString } from 'd3';
import { dataUrl, MissingDataError } from './dataFiles';

/** Rows the parser returns null for are skipped. */
export function loadCsv<T extends object>(file: string, parse: (row: DSVRowString) => T | null): Promise<T[]> {
  return csv(dataUrl(file), (row) => parse(row) ?? undefined).catch(() => {
    throw new MissingDataError(file);
  });
}
