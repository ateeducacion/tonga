// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { annotateImageSvg } from '../src/export/image-alt';
import type { Layer } from '../src/project/schema';

function layer(id: string, object: Record<string, unknown>): Layer {
  return { id, type: 'image', name: '', visible: true, locked: false, object };
}

const svg =
  '<svg><g transform="matrix(1 0 0 1 0 0)" id="L1" ><image xlink:href="x"/></g><g id="L2" ><rect/></g></svg>';

describe('annotateImageSvg', () => {
  it('gives the described image role="img" with a title, found by its id', () => {
    const out = annotateImageSvg(svg, [layer('L1', { id: 'L1', altText: 'Una abubilla posada en una rama' })]);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-labelledby="L1-img-title"');
    expect(out).toContain('<title id="L1-img-title">Una abubilla posada en una rama</title>');
    expect(out).toContain('<g id="L2" >'); // the other group is left exactly as it was
    expect(out).not.toContain('L2-img');
  });

  it('escapes XML in the description', () => {
    const out = annotateImageSvg(svg, [layer('L1', { id: 'L1', altText: 'Mapa <del> con A&B' })]);
    expect(out).toContain('<title id="L1-img-title">Mapa &lt;del&gt; con A&amp;B</title>');
  });

  it('leaves an image without a description alone', () => {
    expect(annotateImageSvg(svg, [layer('L1', { id: 'L1' })])).toBe(svg);
    expect(annotateImageSvg(svg, [layer('L1', { id: 'L1', altText: '   ' })])).toBe(svg);
  });

  it('is a no-op when the described image is not in the SVG', () => {
    expect(annotateImageSvg(svg, [layer('L9', { id: 'L9', altText: 'Una foto' })])).toBe(svg);
  });

  it('annotates an image nested inside a user group, found by its own id', () => {
    const grouped =
      '<svg><g id="G1" ><g transform="matrix(1 0 0 1 0 0)" id="IM1" ><image xlink:href="x"/></g><rect id="R1"/></g></svg>';
    const group = layer('G1', { id: 'G1', objects: [{ id: 'IM1', altText: 'Una foto' }, { id: 'R1' }] });
    const out = annotateImageSvg(grouped, [group]);
    expect(out).toContain('id="IM1" role="img"'); // injected on the nested image's own <g>, not the group's
    expect(out).toContain('<title id="IM1-img-title">Una foto</title>');
    expect(out).not.toContain('G1-img'); // the surrounding group is not an image, so it is left alone
  });
});
