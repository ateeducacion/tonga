// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Layer, Project } from '../src/project/schema';
import { pdfQrSizeWarning, smallestQrPrintCm } from '../src/export/pdf-size';

function qrLayer(id: string, width: number, scaleX = 1, extra: Partial<Layer> = {}): Layer {
  return { id, type: 'group', name: '', visible: true, locked: false, object: { qr: 'https://ej.org', width, scaleX }, ...extra };
}

function project(width: number, height: number, layers: Layer[]): Project {
  return { format: 'tonga', version: 1, title: '', canvas: { width, height, background: { kind: 'transparent' } }, layers };
}

const qrObject = (width: number, scaleX = 1): Record<string, unknown> => ({ qr: 'https://ej.org', width, scaleX });

/** A layer holding a plain group (scaled by `scaleX`) with the given child objects inside. */
function groupLayer(id: string, scaleX: number, children: Record<string, unknown>[], extra: Partial<Layer> = {}): Layer {
  return { id, type: 'group', name: '', visible: true, locked: false, object: { objects: children, scaleX }, ...extra };
}

describe('smallestQrPrintCm', () => {
  it('measures a QR as its share of the canvas across the fitted A4 box', () => {
    // 2000×1000 fits A4 landscape at ~0.421 pt/px; a 200 px QR ≈ 2.97 cm, a 100 px QR ≈ 1.49 cm.
    expect(smallestQrPrintCm(project(2000, 1000, [qrLayer('a', 200)]))!).toBeCloseTo(2.97, 1);
    expect(smallestQrPrintCm(project(2000, 1000, [qrLayer('a', 100)]))!).toBeCloseTo(1.49, 1);
  });

  it('takes the resize scale into account and returns the smallest code', () => {
    const p = project(2000, 1000, [qrLayer('a', 200), qrLayer('b', 400, 0.25)]); // b: 400×0.25 = 100 px
    expect(smallestQrPrintCm(p)!).toBeCloseTo(1.49, 1);
  });

  it('ignores hidden QR codes and is null without any QR', () => {
    expect(smallestQrPrintCm(project(2000, 1000, [qrLayer('a', 100, 1, { visible: false })]))).toBeNull();
    expect(smallestQrPrintCm(project(2000, 1000, []))).toBeNull();
  });

  it('finds a QR grouped with other shapes (the reported false negative)', () => {
    // A 100 px QR grouped, without resizing, must still be measured (before: the group hid it -> null).
    expect(smallestQrPrintCm(project(2000, 1000, [groupLayer('g', 1, [{ type: 'rect' }, qrObject(100)])]))!).toBeCloseTo(1.49, 1);
  });

  it('carries the group scale down to a nested QR', () => {
    // Group scaled to 0.5 around a 200 px QR -> 100 px printed; and a group within a group multiplies.
    expect(smallestQrPrintCm(project(2000, 1000, [groupLayer('g', 0.5, [qrObject(200)])]))!).toBeCloseTo(1.49, 1);
    expect(smallestQrPrintCm(project(2000, 1000, [groupLayer('g', 0.5, [{ objects: [qrObject(400)], scaleX: 0.5 }])]))!).toBeCloseTo(1.49, 1);
  });

  it('ignores a hidden QR inside a group', () => {
    const p = project(2000, 1000, [groupLayer('g', 1, [{ ...qrObject(100), visible: false }, qrObject(200)])]);
    expect(smallestQrPrintCm(p)!).toBeCloseTo(2.97, 1); // the hidden 100 px code is skipped, the 200 px one wins
  });
});

describe('pdfQrSizeWarning', () => {
  it('warns below the minimum and stays quiet above it', () => {
    expect(pdfQrSizeWarning(project(2000, 1000, [qrLayer('a', 100)]))).toContain('1.5 cm');
    expect(pdfQrSizeWarning(project(2000, 1000, [qrLayer('a', 200)]))).toBeNull();
    expect(pdfQrSizeWarning(project(2000, 1000, []))).toBeNull();
  });

  it('still warns about a small QR after it is grouped', () => {
    expect(pdfQrSizeWarning(project(2000, 1000, [groupLayer('g', 1, [{ type: 'rect' }, qrObject(100)])]))).toContain('1.5 cm');
  });
});
