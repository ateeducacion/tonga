// @vitest-environment node
// Shapes of the QR code (#120). Rendered off a real Node canvas and read back with a QR decoder,
// so every combination of module and corner shape is proven to still scan, in PNG and in SVG.
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import {
  makeQr,
  QR_CORNER_SHAPES,
  QR_MODULE_SHAPES,
  QR_QUIET_ZONE,
  QR_MAX_IMAGE_AREA,
  FINDER,
  qrPathData,
  qrStyledPathData,
  readQr,
  type QrCornerShape,
  type QrModuleShape,
} from '../src/canvas/qr';

const TEXT = 'https://www3.gobiernodecanarias.org/medusa/ecoescuela/ate/';
const SCALE = 12;

function pathFor(mod: QrModuleShape, cor: QrCornerShape): { d: string; size: number; rule: 'nonzero' | 'evenodd' } {
  const square = mod === 'square' && cor === 'square';
  const { d, size } = square ? qrPathData(TEXT) : qrStyledPathData(TEXT, mod, cor);
  return { d, size, rule: square ? 'nonzero' : 'evenodd' };
}

/** jsQR on the pixels of a Path2D fill of the module path. */
function decodePng(d: string, size: number, rule: 'nonzero' | 'evenodd'): string | null {
  const px = size * SCALE;
  const canvas = createCanvas(px, px);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.save();
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(d), rule);
  ctx.restore();
  const { data } = ctx.getImageData(0, 0, px, px);
  return jsQR(data, px, px)?.data ?? null;
}

/** jsQR on the pixels of the same code written as an SVG and rasterised. */
async function decodeSvg(d: string, size: number, rule: 'nonzero' | 'evenodd'): Promise<string | null> {
  const px = size * SCALE;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
    `<path d="${d}" fill="#000000" fill-rule="${rule}"/></svg>`;
  const img = await loadImage(Buffer.from(svg));
  const canvas = createCanvas(px, px);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, px, px);
  const { data } = ctx.getImageData(0, 0, px, px);
  return jsQR(data, px, px)?.data ?? null;
}

describe('qrStyledPathData', () => {
  it('keeps the same module grid and quiet zone as the square code', () => {
    expect(qrStyledPathData('hola', 'dots', 'circular').size).toBe(21 + 2 * QR_QUIET_ZONE);
  });

  it('draws the three position patterns whole, whatever the module shape', () => {
    // Circular corners: three eyes, each three circles, each circle two arcs ('a').
    const { d } = qrStyledPathData('hola', 'square', 'circular');
    expect((d.match(/a/g) ?? []).length).toBeGreaterThanOrEqual(3 * 3 * 2);
  });
});

describe('makeQr shapes', () => {
  it('remembers the shapes, and defaults to square', () => {
    expect(readQr(makeQr({ text: 'a', color: '#000', background: '#fff' }, 100))).toMatchObject({ moduleShape: 'square', cornerShape: 'square' });
    expect(readQr(makeQr({ text: 'a', color: '#000', background: '#fff', moduleShape: 'rounded', cornerShape: 'circular' }, 100))).toMatchObject({
      moduleShape: 'rounded',
      cornerShape: 'circular',
    });
  });

  it('fills a shaped code with the even-odd rule, so the eyes stay hollow', () => {
    const [, modules] = makeQr({ text: 'a', color: '#000', background: '#fff', moduleShape: 'dots', cornerShape: 'circular' }, 100).getObjects();
    expect((modules as { fillRule?: string }).fillRule).toBe('evenodd');
  });
});

/**
 * Like decodePng, but paints a solid block over the centre, as a centre image would. The block's side
 * is centrePieces' own (the smaller of the QR_MAX_IMAGE_AREA square and the space clear of the finders),
 * and `cover` is its colour: a light block on a light code is the hardest case for the decoder.
 */
function decodeCovered(d: string, size: number, rule: 'nonzero' | 'evenodd', cover: string): string | null {
  const px = size * SCALE;
  const canvas = createCanvas(px, px);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.save();
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#000000';
  ctx.fill(new Path2D(d), rule);
  const side = Math.min(Math.sqrt(QR_MAX_IMAGE_AREA) * size, size - 2 * (QR_QUIET_ZONE + FINDER));
  ctx.fillStyle = cover;
  ctx.fillRect((size - side) / 2, (size - side) / 2, side, side);
  ctx.restore();
  const { data } = ctx.getImageData(0, 0, px, px);
  return jsQR(data, px, px)?.data ?? null;
}

describe('a centre image (#121)', () => {
  // Short links make the smallest codes (fewest modules), the hardest case for a centre block; a light
  // block on a light code is harder than a dark one. Both must still decode at level H.
  const LINKS = { corto: 'https://example.org', largo: `${TEXT}recurso/${'x'.repeat(60)}` };
  for (const [name, link] of Object.entries(LINKS)) {
    for (const cover of ['#ffffff', '#000000']) {
      it(`still scans with a ${cover === '#ffffff' ? 'light' : 'dark'} centre block (${name} link)`, () => {
        const { d, size } = qrPathData(link, 'H');
        expect(decodeCovered(d, size, 'nonzero', cover)).toBe(link);
      });
    }
  }

  it('also scans with shaped modules and a light centre block', () => {
    const { d, size } = qrStyledPathData(TEXT, 'dots', 'circular', 'H');
    expect(decodeCovered(d, size, 'evenodd', '#ffffff')).toBe(TEXT);
  });
});

describe('every shape combination still scans', () => {
  for (const mod of QR_MODULE_SHAPES) {
    for (const cor of QR_CORNER_SHAPES) {
      it(`${mod} modules with ${cor} corners decode in PNG and SVG`, async () => {
        const { d, size, rule } = pathFor(mod, cor);
        expect(decodePng(d, size, rule)).toBe(TEXT);
        expect(await decodeSvg(d, size, rule)).toBe(TEXT);
      });
    }
  }
});
