// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { qrAltText } from '../src/canvas/qr';
import { annotateQrSvg } from '../src/export/qr-alt';
import type { Layer } from '../src/project/schema';

function layer(id: string, object: Record<string, unknown>): Layer {
  return { id, type: 'group', name: '', visible: true, locked: false, object };
}

const svg =
  '<svg><g transform="matrix(1 0 0 1 0 0)" id="L1" ><path d="M0 0"/></g><g id="L2" ><rect/></g></svg>';

describe('qrAltText', () => {
  it('names the code and describes where it leads', () => {
    expect(qrAltText({ text: 'https://ej.org' })).toEqual({ label: 'Código QR', desc: 'Enlace o texto codificado: https://ej.org' });
    expect(qrAltText({ text: 'https://ej.org', caption: 'El vídeo' }).label).toBe('Código QR: El vídeo');
  });
});

describe('annotateQrSvg', () => {
  it('gives the QR group role="img" with a title and description, found by its id', () => {
    const out = annotateQrSvg(svg, [layer('L1', { qr: 'https://ej.org', id: 'L1' })]);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-labelledby="L1-qr-title"');
    expect(out).toContain('aria-describedby="L1-qr-desc"');
    expect(out).toContain('<title id="L1-qr-title">Código QR</title>');
    expect(out).toContain('<desc id="L1-qr-desc">Enlace o texto codificado: https://ej.org</desc>');
    expect(out).toContain('<g id="L2" >'); // the other group is left exactly as it was
    expect(out).not.toContain('L2-qr');
  });

  it('uses the caption in the title and escapes XML in the text', () => {
    const out = annotateQrSvg(svg, [layer('L1', { qr: 'https://ej.org?a=1&b=2', id: 'L1', qrCaption: 'Mapa <del> volcán' })]);
    expect(out).toContain('<title id="L1-qr-title">Código QR: Mapa &lt;del&gt; volcán</title>');
    expect(out).toContain('codificado: https://ej.org?a=1&amp;b=2');
  });

  it('leaves a non-QR layer alone', () => {
    expect(annotateQrSvg(svg, [layer('L2', { id: 'L2' })])).toBe(svg);
  });

  it('is a no-op when the QR group is not in the SVG (e.g. a QR ungrouped for .elpx)', () => {
    expect(annotateQrSvg(svg, [layer('L9', { qr: 'https://ej.org', id: 'L9' })])).toBe(svg);
  });

  it('annotates a QR nested inside a user group, found by its own id', () => {
    const grouped =
      '<svg><g id="G1" ><g transform="matrix(1 0 0 1 0 0)" id="QR1" ><path d="M0 0"/></g><rect id="R1"/></g></svg>';
    const group = layer('G1', { id: 'G1', objects: [{ qr: 'https://ej.org', id: 'QR1' }, { id: 'R1' }] });
    const out = annotateQrSvg(grouped, [group]);
    expect(out).toContain('id="QR1" role="img"'); // injected on the nested QR's own <g>, not the group's
    expect(out).toContain('aria-labelledby="QR1-qr-title"');
    expect(out).toContain('<title id="QR1-qr-title">Código QR</title>');
    expect(out).toContain('<desc id="QR1-qr-desc">Enlace o texto codificado: https://ej.org</desc>');
    expect(out).not.toContain('G1-qr'); // the surrounding group is not a QR, so it is left alone
  });
});
