/** Accepts a decimal comma as well as a point, since the team types numbers in Slovenian. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface NumberFieldOptions {
  accepts(value: number): boolean;
  onChange(value: number): void;
}

export interface NumberField {
  show(value: number): void;
}

/**
 * A text field for decimals that updates as you type, marks values it can't use, and returns to the last
 * accepted value when you leave it.
 */
export function bindNumberField(input: HTMLInputElement, { accepts, onChange }: NumberFieldOptions): NumberField {
  let shown = input.value;

  input.addEventListener('input', () => {
    const value = parseDecimal(input.value);
    const valid = value !== null && accepts(value);
    input.setAttribute('aria-invalid', String(!valid));
    if (valid) onChange(value);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });
  input.addEventListener('change', () => {
    input.value = shown;
    input.setAttribute('aria-invalid', 'false');
  });

  return {
    show(value) {
      shown = String(value);
      // Rewriting the field while someone types in it would move their cursor and undo a half-typed "0,".
      if (document.activeElement !== input) input.value = shown;
    },
  };
}
