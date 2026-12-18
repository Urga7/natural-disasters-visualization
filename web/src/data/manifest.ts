import { dataUrl, MissingDataError } from './dataFiles';

export interface ManifestLayer {
  files: string[];
  rows: number;
  value: { field: string; unit: string };
  coverage: { first: string | null; last: string | null };
  source: string;
  notes?: string;
}

export interface Manifest {
  window: { start: number; end: number };
  layers: Partial<Record<string, ManifestLayer>>;
}

export async function loadManifest(): Promise<Manifest> {
  const response = await fetch(dataUrl('manifest.json'));
  if (!response.ok) throw new MissingDataError('manifest.json');
  try {
    return (await response.json()) as Manifest;
  } catch {
    throw new MissingDataError('manifest.json');
  }
}
