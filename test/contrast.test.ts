// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from '../src/canvas/contrast';

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
  });

  it('accepts a missing hash and is 0 for anything unparseable', () => {
    expect(relativeLuminance('ffffff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('transparent')).toBe(0);
  });

  it('orders colours by lightness', () => {
    expect(relativeLuminance('#ff0000')).toBeGreaterThan(relativeLuminance('#0000ff'));
  });
});

describe('contrastRatio', () => {
  it('is 21:1 for black on white and 1:1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });

  it('does not depend on the order of the two colours', () => {
    expect(contrastRatio('#1f2937', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#1f2937'), 5);
  });

  it('is below 3 for a low-contrast pair and at least 3 for a readable one', () => {
    expect(contrastRatio('#999999', '#ffffff')).toBeLessThan(3);
    expect(contrastRatio('#1f2937', '#ffffff')).toBeGreaterThanOrEqual(3);
  });
});
