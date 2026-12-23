// @vitest-environment node
// The tactile locator mark around a QR code (#123, part 1: frame). Measured in real millimetres
// (ONCE Comisión Braille), turned into pixels with a document pxPerMm, and drawn outside the code's
// quiet zone so the code still decodes. makeQr builds plain Fabric objects, so this runs under bun.
import { Circle, Rect } from 'fabric';
import { describe, expect, it } from 'vitest';
import { QR_MARK_MM, makeQr, readQr } from '../src/canvas/qr';

const TEXT = 'https://example.org';
const PX_PER_MM = 4; // a round document scale for the sums below
const base = { text: TEXT, color: '#000000', background: '#ffffff' } as const;
const gap = QR_MARK_MM.gap * PX_PER_MM;
const thickness = QR_MARK_MM.thickness * PX_PER_MM;
const dia = QR_MARK_MM.dotDiameter * PX_PER_MM;

describe('tactile mark (#123)', () => {
  it('draws no mark by default, or when pxPerMm is unknown', () => {
    const plain = makeQr(base, 200);
    expect(readQr(plain)?.mark).toBe('none');
    expect(makeQr({ ...base, mark: 'none' }, 200, undefined, PX_PER_MM).width).toBe(plain.width);
    expect(makeQr({ ...base, mark: 'frame-solid' }, 200).width).toBe(plain.width); // no pxPerMm → no mark
  });

  it('a continuous frame sits a gap beyond the code, with real-mm thickness', () => {
    const side = 200;
    const qr = makeQr({ ...base, mark: 'frame-solid' }, side, undefined, PX_PER_MM);
    // Outer extent = code + a gap and a thickness on each side.
    expect(qr.width).toBeCloseTo(side + 2 * gap + 2 * thickness, 0);
    expect(qr.height).toBeCloseTo(side + 2 * gap + 2 * thickness, 0);
    const frame = qr.getObjects().find((o): o is Rect => o instanceof Rect && o.stroke === '#000000');
    expect(frame?.strokeWidth).toBeCloseTo(thickness, 5);
    expect(readQr(qr)?.mark).toBe('frame-solid');
  });

  it('a dotted frame uses 1.5 mm dots no more than 2.75 mm apart', () => {
    const side = 200;
    const qr = makeQr({ ...base, mark: 'frame-dotted' }, side, undefined, PX_PER_MM);
    expect(qr.width).toBeCloseTo(side + 2 * gap + 2 * dia, 0);
    const dots = qr.getObjects().filter((o): o is Circle => o instanceof Circle);
    expect(dots.length).toBeGreaterThanOrEqual(8); // at least the four corners of each edge
    for (const dot of dots) expect(dot.radius).toBeCloseTo(dia / 2, 5);
    // The dots along the top edge are no more than (diameter + 2.75 mm) apart, centre to centre.
    const r = side / 2 + gap + dia / 2;
    const maxPitch = dia + QR_MARK_MM.dotMaxGap * PX_PER_MM;
    const top = dots.filter((d) => Math.abs((d.top ?? 0) + r) < 0.5).map((d) => d.left ?? 0).sort((a, b) => a - b);
    expect(top.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < top.length; i++) expect(top[i]! - top[i - 1]!).toBeLessThanOrEqual(maxPitch + 0.01);
    expect(readQr(qr)?.mark).toBe('frame-dotted');
  });

  it('keeps the same real-mm size whatever size the code has', () => {
    // The margin the mark adds (2·gap + 2·thickness) depends only on pxPerMm, not on the code's size.
    const small = makeQr({ ...base, mark: 'frame-solid' }, 120, undefined, PX_PER_MM);
    const large = makeQr({ ...base, mark: 'frame-solid' }, 400, undefined, PX_PER_MM);
    expect(small.width - 120).toBeCloseTo(large.width - 400, 0);
    expect(small.width - 120).toBeCloseTo(2 * gap + 2 * thickness, 0);
  });
});
