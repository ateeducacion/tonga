// @vitest-environment node
// The tactile locator mark of a QR code (#123): a frame all around it, or a right angle at one corner.
// Measured in real millimetres (ONCE Comisión Braille), turned into pixels with a document pxPerMm, and
// drawn outside the code's quiet zone so the code still decodes. makeQr builds plain Fabric objects, so
// this runs under bun.
import { Circle, Rect } from 'fabric';
import { describe, expect, it } from 'vitest';
import { QR_MARK_MM, makeQr, readQr, type QrMark } from '../src/canvas/qr';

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
    expect(makeQr({ ...base, mark: 'angle' }, 200).width).toBe(plain.width);
  });

  it('draws nothing for a mark it does not know, such as one from a newer Tonga', () => {
    const plain = makeQr(base, 200);
    const qr = makeQr({ ...base, mark: 'hexagon' as QrMark }, 200, undefined, PX_PER_MM);
    expect(qr.getObjects()).toHaveLength(plain.getObjects().length);
    expect(qr.width).toBe(plain.width);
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

  it('an angle hugs one corner with two real-mm arms', () => {
    const side = 200;
    const qr = makeQr({ ...base, mark: 'angle' }, side, undefined, PX_PER_MM);
    const arm = QR_MARK_MM.angleArm * PX_PER_MM;
    // The angle reaches beyond the code on one corner only: a gap and a thickness on that side.
    expect(qr.width).toBeCloseTo(side + gap + thickness, 0);
    expect(qr.height).toBeCloseTo(side + gap + thickness, 0);
    const arms = qr.getObjects().filter((o): o is Rect => o instanceof Rect && o.fill === '#000000' && (o.strokeWidth ?? 0) === 0);
    expect(arms.length).toBe(2);
    for (const a of arms) {
      expect(Math.min(a.width ?? 0, a.height ?? 0)).toBeCloseTo(thickness, 5); // arm width
      expect(Math.max(a.width ?? 0, a.height ?? 0)).toBeCloseTo(arm, 5); // arm length
    }
    expect(arms.some((a) => (a.width ?? 0) > (a.height ?? 0))).toBe(true); // one horizontal arm
    expect(arms.some((a) => (a.height ?? 0) > (a.width ?? 0))).toBe(true); // one vertical arm
    expect(readQr(qr)?.mark).toBe('angle');
  });

  it('keeps the angle at its real-mm size whatever size the code has', () => {
    const small = makeQr({ ...base, mark: 'angle' }, 120, undefined, PX_PER_MM);
    const large = makeQr({ ...base, mark: 'angle' }, 400, undefined, PX_PER_MM);
    expect(small.width - 120).toBeCloseTo(large.width - 400, 0);
    expect(small.width - 120).toBeCloseTo(gap + thickness, 0); // one corner only
  });
});
