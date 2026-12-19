import { describe, expect, it } from 'vitest';
import { parseSearchTerm, SEARCH_MAX_LENGTH } from './search';

describe('parseSearchTerm', () => {
  it('gives an empty string when there is nothing', () => {
    expect(parseSearchTerm(undefined)).toBe('');
    expect(parseSearchTerm('')).toBe('');
    expect(parseSearchTerm('   ')).toBe('');
  });

  it('keeps a normal word', () => {
    expect(parseSearchTerm('sage')).toBe('sage');
  });

  it('tidies the blanks', () => {
    expect(parseSearchTerm('  white \n  sage\t bundle ')).toBe('white sage bundle');
  });

  it('takes the first value when q is repeated', () => {
    expect(parseSearchTerm(['sage', 'resin'])).toBe('sage');
    expect(parseSearchTerm([])).toBe('');
  });

  it('drops the NUL character, which the API refuses', () => {
    expect(parseSearchTerm('sa\0ge')).toBe('sage');
    expect(parseSearchTerm('\0')).toBe('');
  });

  it('cuts the text to the length the API accepts', () => {
    const term = parseSearchTerm('a'.repeat(300));
    expect(term).toHaveLength(SEARCH_MAX_LENGTH);
  });

  it('does not end on a blank after the cut', () => {
    const term = parseSearchTerm(`${'a'.repeat(SEARCH_MAX_LENGTH - 1)} b`);
    expect(term).toBe('a'.repeat(SEARCH_MAX_LENGTH - 1));
  });
});
