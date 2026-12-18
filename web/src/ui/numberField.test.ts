import { describe, expect, it } from 'vitest';
import { parseDecimal } from './numberField';

describe('parseDecimal', () => {
  it('reads decimals written with a point or a comma', () => {
    expect(parseDecimal('2.5')).toBe(2.5);
    expect(parseDecimal(' 1,5 ')).toBe(1.5);
    expect(parseDecimal('-3')).toBe(-3);
  });

  it('rejects anything that is not a finite number', () => {
    for (const text of ['', '  ', 'abc', '1,5,0', 'Infinity']) expect(parseDecimal(text)).toBeNull();
  });
});
