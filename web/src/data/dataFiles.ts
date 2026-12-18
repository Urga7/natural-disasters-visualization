export class MissingDataError extends Error {
  constructor(file: string) {
    super(`Could not load ${file}. Generate the data first: python -m pipeline all`);
    this.name = 'MissingDataError';
  }
}

export function dataUrl(file: string): string {
  return `${import.meta.env.BASE_URL}${file}`;
}
