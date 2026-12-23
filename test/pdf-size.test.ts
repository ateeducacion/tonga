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
});

describe('pdfQrSizeWarning', () => {
  it('warns below the minimum and stays quiet above it', () => {
    expect(pdfQrSizeWarning(project(2000, 1000, [qrLayer('a', 100)]))).toContain('1.5 cm');
    expect(pdfQrSizeWarning(project(2000, 1000, [qrLayer('a', 200)]))).toBeNull();
    expect(pdfQrSizeWarning(project(2000, 1000, []))).toBeNull();
  });
});
