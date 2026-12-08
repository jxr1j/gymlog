import { describe, expect, it } from 'vitest';
import { formatDuration, formatNumber, formatReps, formatVolume, formatWeight, parseDecimal } from './format';

describe('format', () => {
  it('formats durations', () => {
    expect(formatDuration(5_000)).toBe('0:05');
    expect(formatDuration(754_000)).toBe('12:34');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
    expect(formatDuration(-10)).toBe('0:00');
  });

  it('formats rep targets', () => {
    expect(formatReps(8, 12)).toBe('8–12');
    expect(formatReps(10, undefined)).toBe('10');
    expect(formatReps(10, 10)).toBe('10');
    expect(formatReps(undefined, undefined)).toBe('–');
  });

  it('formats weights with decimal comma and without trailing zeros', () => {
    expect(formatWeight(82.5)).toBe('82,5');
    expect(formatWeight(100)).toBe('100');
    expect(formatWeight(1.25)).toBe('1,25');
    expect(formatWeight(null)).toBe('');
  });

  it('groups thousands with an apostrophe', () => {
    expect(formatNumber(12345)).toBe('12’345');
    expect(formatVolume(12345.6)).toBe('12’346 kg');
  });

  it('parses comma and dot decimals', () => {
    expect(parseDecimal('82,5')).toBe(82.5);
    expect(parseDecimal('82.5')).toBe(82.5);
    expect(parseDecimal(' 100 ')).toBe(100);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('-5')).toBeNull();
  });
});
