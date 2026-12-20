import { describe, expect, it, vi } from 'vitest';
import { Group } from 'fabric';
import { Editor } from '../src/canvas/editor';
import {
  buildRecipe, CANVAS_PRESETS, isRecipe, MAX_RECIPE_ITEMS, RECIPE_FORMAT, RECIPE_VERSION, RecipeError,
} from '../src/canvas/recipe';
import { ImportError } from '../src/import/sniff';
import { internDataUrls } from '../src/project/file';
import { newProject, parseProject, ProjectError, serializeProject } from '../src/project/schema';

function samplePngDataUrl(): string {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 16;
  return c.toDataURL('image/png');
}

describe('declarative recipes', () => {
  it('identifies recipe objects and compiles a rich scene with all item kinds', async () => {
    const png = samplePngDataUrl();
    const resolve = (src: string) => (src.startsWith('data:') ? src : png);
    const recipe = {
      format: RECIPE_FORMAT,
      version: RECIPE_VERSION,
      title: 'Ficha Canarias',
      canvas: { preset: '16:9', background: { kind: 'color', color: '#fbf3e9' } },
      items: [
        {
          id: 'title', kind: 'text', text: 'La abubilla', x: 960, y: 100, width: 900,
          fontSize: 48, fontFamily: 'Atkinson Hyperlegible', fill: '#12615a',
          bold: true, italic: true, underline: true, textAlign: 'left',
          shadow: { color: '#1f2937', blur: 8, offsetX: 2, offsetY: 3 },
        },
        {
          id: 'box', kind: 'shape', shape: 'roundRect', x: 400, y: 400, width: 320, height: 220,
          fill: { from: '#fde68a', to: '#f28c28', direction: 'diagonal' },
          stroke: '#12615a', strokeWidth: 4, lineStyle: 'dashed',
          text: 'Ave nidificante', textColor: '#1f2937', fontFamily: 'Arial', fontSize: 22,
        },
        { id: 'c1', kind: 'shape', shape: 'circle', x: 900, y: 400, width: 140, fill: 'transparent', stroke: null, strokeWidth: 0 },
        { id: 'e1', kind: 'shape', shape: 'ellipse', x: 1100, y: 400, width: 160, height: 90, fill: null },
        { id: 'r1', kind: 'shape', shape: 'rect', x: 1300, y: 400, width: 120, height: 80 },
        { id: 't1', kind: 'shape', shape: 'triangle', x: 1500, y: 400, width: 120, height: 100 },
        { id: 'l1', kind: 'shape', shape: 'line', x: 1650, y: 400, width: 140, lineStyle: 'dotted' },
        { id: 's1', kind: 'shape', shape: 'star', x: 200, y: 700, width: 120, height: 120, shadow: null },
        { id: 'a1', kind: 'shape', shape: 'arrowLine', x: 420, y: 700, width: 160, height: 60 },
        { id: 'img_lib', kind: 'image', src: 'repositorios/aves/Abubilla.png', x: 600, y: 600, width: 200 },
        { id: 'img_data', kind: 'image', src: png, x: 900, y: 600, height: 120 },
        { id: 'img_auto', kind: 'image', src: png, x: 1100, y: 600 },
        { id: 'qr1', kind: 'qr', text: 'https://ateeducacion.github.io/tonga/', x: 1700, y: 880, size: 160, color: '#1f2937', background: 'transparent' },
        { id: 'qr2', kind: 'qr', text: 'Tonga', x: 1500, y: 880, background: '#ffffff' },
        { kind: 'diagram', diagram: 'venn', x: 1200, y: 800, width: 300, height: 200, visible: false, locked: true, opacity: 0.8 },
        { id: 'conn', kind: 'connector', from: 'box', to: 'img_lib', arrow: true, stroke: '#12615a', strokeWidth: 4, lineStyle: 'dashed' },
        { id: 'conn_plain', kind: 'connector', from: 'c1', to: 'e1', arrow: false },
        {
          id: 'vec', kind: 'svg',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><script>alert(1)</script><image href="https://tracker.invalid/x.png" width="10" height="10"/><rect width="80" height="40" fill="#12615a"/></svg>',
          x: 300, y: 900, width: 120, visible: false, locked: true, opacity: 0.75, angle: 15,
        },
        {
          id: 'vec_auto', kind: 'svg',
          svg: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40"><circle cx="30" cy="20" r="15" fill="#f28c28"/></svg>',
          x: 500, y: 900,
        },
      ],
    };

    expect(isRecipe(recipe)).toBe(true);
    expect(isRecipe({ format: 'tonga' })).toBe(false);

    const project = await buildRecipe(JSON.stringify(recipe), resolve);
    expect(project.title).toBe('Ficha Canarias');
    expect(project.canvas).toEqual({ ...CANVAS_PRESETS['16:9'], background: { kind: 'color', color: '#fbf3e9' } });
    expect(parseProject(serializeProject(project))).toEqual(project);

    const vecLayer = project.layers.find((l) => l.id === 'vec');
    expect(vecLayer).toMatchObject({ visible: false, locked: true, object: { opacity: 0.75, angle: 15 } });
    const innerText = project.layers.find((l) => l.object.attachedTo === 'box');
    expect(innerText).toBeDefined();
    expect(project.layers.some((l) => l.id === 'conn' && l.object.connectArrow === true)).toBe(true);
    expect(project.layers.some((l) => l.id === 'img_lib' && l.object.src === 'repositorios/aves/Abubilla.png')).toBe(true);
  });

  it('supports defaults, defaultSize in append mode, templates, and .tonga v1 passthrough', async () => {
    const png = samplePngDataUrl();
    const resolve = (s: string) => (s.startsWith('data:') ? s : png);

    const empty = await buildRecipe({ format: RECIPE_FORMAT, version: RECIPE_VERSION }, resolve);
    expect(empty.canvas).toEqual({ width: 1123, height: 794, background: { kind: 'transparent' } });
    expect(empty.layers).toEqual([]);

    const centeredOn169 = await buildRecipe(
      { format: RECIPE_FORMAT, version: RECIPE_VERSION, items: [{ kind: 'text', text: 'Centro 16:9' }] },
      resolve,
      { defaultSize: { width: 1920, height: 1080 }, allowTemplate: false },
    );
    expect(centeredOn169.layers[0]?.object).toMatchObject({ left: 960, top: 540 });

    const withTemplate = await buildRecipe({
      format: RECIPE_FORMAT,
      version: RECIPE_VERSION,
      template: 'cover-panel',
      canvas: { width: 1280, height: 720, background: { kind: 'image', src: 'repositorios/FondosMar/mar.jpeg' } },
      items: [{ kind: 'image', src: 'repositorios/aves/Abubilla.png', width: 180 }],
    }, resolve);
    expect(withTemplate.layers.length).toBeGreaterThan(5);

    const passthrough = await buildRecipe(newProject(400, 300, { kind: 'color', color: '#ffffff' }), resolve);
    expect(passthrough.canvas).toEqual({ width: 400, height: 300, background: { kind: 'color', color: '#ffffff' } });
  });

  it('interns inline data: URLs in background and nested groups with deduplication', async () => {
    const png = samplePngDataUrl();
    const store = vi.fn(async () => `asset:${'a'.repeat(64)}`);
    const project = parseProject(serializeProject({
      format: 'tonga',
      version: 1,
      title: 'Internado',
      canvas: { width: 400, height: 300, background: { kind: 'image', src: png } },
      layers: [
        {
          id: 'g1',
          type: 'group',
          name: 'Grupo',
          visible: true,
          locked: false,
          object: {
            type: 'Group',
            objects: [{ type: 'Image', src: png, assetSrc: png }],
          },
        },
        {
          id: 'r1',
          type: 'rect',
          name: 'Caja',
          visible: true,
          locked: false,
          object: { type: 'Rect', left: 100, top: 100, width: 50, height: 50 },
        },
      ],
    }));

    const interned = await internDataUrls(project, store);
    expect(store).toHaveBeenCalledTimes(1);
    expect(interned.canvas.background).toEqual({ kind: 'image', src: `asset:${'a'.repeat(64)}` });
    const child = (interned.layers[0]?.object.objects as Record<string, unknown>[])[0];
    expect(child).toMatchObject({ src: `asset:${'a'.repeat(64)}`, assetSrc: `asset:${'a'.repeat(64)}` });
  });

  it('keeps Editor atomic on image errors, restores title on undo, and remaps nested group ids on append', async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    const png = samplePngDataUrl();
    const resolve = (s: string) => (s.includes('missing') ? Promise.reject(new Error('404')) : s.startsWith('data:') ? s : png);
    const editor = new Editor(document.getElementById('c') as HTMLCanvasElement, resolve);

    await editor.open({ ...newProject(800, 600), title: 'Original' });
    editor.addText('Inicial');

    const badBg = await buildRecipe({
      format: RECIPE_FORMAT,
      version: RECIPE_VERSION,
      title: 'Roto',
      canvas: { width: 1920, height: 1080, background: { kind: 'image', src: 'repositorios/missing/x.png' } },
      items: [{ kind: 'shape', shape: 'rect' }],
    }, resolve);

    await expect(editor.replace(badBg)).rejects.toThrowError('404');
    await expect(editor.setBackground({ kind: 'image', src: 'repositorios/missing/x.png' })).rejects.toThrowError('404');
    expect(editor.size).toEqual({ width: 800, height: 600 });
    expect(editor.currentTitle).toBe('Original');
    expect(editor.layers().map((l) => l.name)).toEqual(['Texto 1']);

    // Connect two shapes, then group one of them with another shape so a nested group child is connected.
    editor.addShape('rect');
    const rectId = editor.selected()[0]?.id ?? '';
    editor.addShape('circle');
    const circleId = editor.selected()[0]?.id ?? '';
    editor.select([rectId, circleId]);
    expect(editor.connect(true)).toBe(true);
    editor.addShape('triangle');
    const triId = editor.selected()[0]?.id ?? '';
    editor.select([rectId, triId]);
    editor.group();

    const beforeAppend = editor.toProject();
    const firstReplace = await buildRecipe({
      format: RECIPE_FORMAT,
      version: RECIPE_VERSION,
      title: 'Título reemplazado',
      items: [{ id: 'only', kind: 'text', text: 'Nuevo' }],
    }, resolve);

    await editor.replace(firstReplace);
    expect(editor.currentTitle).toBe('Título reemplazado');
    await editor.undo();
    expect(editor.currentTitle).toBe('Original');

    // Appending the grouped+connected layers remaps both top-level and nested child ids.
    const appendedIds = await editor.appendLayers(beforeAppend.layers);
    expect(appendedIds).toHaveLength(beforeAppend.layers.length);
    const allIds: string[] = [];
    const collect = (list: readonly { id?: string }[]) => {
      for (const o of list) {
        if (o.id) allIds.push(o.id);
        if (o instanceof Group) collect(o.getObjects());
      }
    };
    collect(editor.canvas.getObjects());
    expect(new Set(allIds).size).toBe(allIds.length);
    const connectors = editor.toProject().layers.filter((l) => typeof l.object.connectFrom === 'string');
    expect(connectors).toHaveLength(2);
    expect(connectors[0]?.object.connectFrom).not.toBe(connectors[1]?.object.connectFrom);

    expect(await editor.appendLayers([])).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{bad', RecipeError],
    ['non-object JSON', '[]', RecipeError],
    ['wrong format', { format: 'other', version: 1 }, RecipeError],
    ['unknown top-level key', { format: RECIPE_FORMAT, version: 1, extra: true }, RecipeError],
    ['invalid version', { format: RECIPE_FORMAT, version: 0 }, RecipeError],
    ['future version', { format: RECIPE_FORMAT, version: 99 }, RecipeError],
    ['non-string title', { format: RECIPE_FORMAT, version: 1, title: 42 }, RecipeError],
    ['non-object canvas', { format: RECIPE_FORMAT, version: 1, canvas: 12 }, RecipeError],
    ['unknown canvas key', { format: RECIPE_FORMAT, version: 1, canvas: { dpi: 300 } }, RecipeError],
    ['unknown preset', { format: RECIPE_FORMAT, version: 1, canvas: { preset: 'a0' } }, RecipeError],
    ['prototype preset key', { format: RECIPE_FORMAT, version: 1, canvas: { preset: 'toString' } }, RecipeError],
    ['bad width', { format: RECIPE_FORMAT, version: 1, canvas: { width: 99999 } }, RecipeError],
    ['bad background type', { format: RECIPE_FORMAT, version: 1, canvas: { background: 'red' } }, ProjectError],
    ['remote background image', { format: RECIPE_FORMAT, version: 1, canvas: { background: { kind: 'image', src: 'https://evil.invalid/a.png' } } }, ProjectError],
    ['unknown template', { format: RECIPE_FORMAT, version: 1, template: 'missing' }, RecipeError],
    ['non-array items', { format: RECIPE_FORMAT, version: 1, items: {} }, RecipeError],
    ['too many items', { format: RECIPE_FORMAT, version: 1, items: Array.from({ length: MAX_RECIPE_ITEMS + 1 }, () => ({ kind: 'text', text: 'x' })) }, RecipeError],
    ['bad item entry', { format: RECIPE_FORMAT, version: 1, items: [123] }, RecipeError],
    ['unknown item key (fontsize typo)', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', fontsize: 20 }] }, RecipeError],
    ['bad id', { format: RECIPE_FORMAT, version: 1, items: [{ id: 'bad id!', kind: 'text', text: 'x' }] }, RecipeError],
    ['duplicate id', { format: RECIPE_FORMAT, version: 1, items: [{ id: 'dup', kind: 'text', text: 'a' }, { id: 'dup', kind: 'text', text: 'b' }] }, RecipeError],
    ['bad number', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', opacity: 2 }] }, RecipeError],
    ['bad boolean', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', bold: 'yes' }] }, RecipeError],
    ['empty fontFamily', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', fontFamily: '   ' }] }, RecipeError],
    ['bad textAlign', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', textAlign: 'justify' }] }, RecipeError],
    ['bad lineStyle', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'rect', lineStyle: 'wavy' }] }, RecipeError],
    ['bad color', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', fill: 'red' }] }, RecipeError],
    ['bad gradient', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'rect', fill: { from: '#000000', to: '#ffffff', direction: 'radial' } }] }, RecipeError],
    ['unknown gradient key', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'rect', fill: { from: '#000000', to: '#ffffff', direction: 'horizontal', extra: 1 } }] }, RecipeError],
    ['bad fill value', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'rect', fill: 42 }] }, RecipeError],
    ['bad shadow', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', shadow: 'yes' }] }, RecipeError],
    ['unknown shadow key', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text', text: 'a', shadow: { spread: 5 } }] }, RecipeError],
    ['text missing text', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'text' }] }, RecipeError],
    ['unknown shape', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'octagon' }] }, RecipeError],
    ['non-string inside text', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'shape', shape: 'rect', text: 123 }] }, RecipeError],
    ['remote image', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'image', src: 'https://evil.invalid/a.png' }] }, RecipeError],
    ['path traversal image', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'image', src: 'repositorios/../secret.png' }] }, RecipeError],
    ['qr missing text', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'qr' }] }, RecipeError],
    ['unknown diagram', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'diagram', diagram: 'pie' }] }, RecipeError],
    ['diagram with unknown id key', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'diagram', diagram: 'venn', id: 'd1' }] }, RecipeError],
    ['connector missing endpoints', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'connector', from: 1, to: 2 }] }, RecipeError],
    ['connector self-loop', { format: RECIPE_FORMAT, version: 1, items: [{ id: 'b1', kind: 'shape', shape: 'rect' }, { kind: 'connector', from: 'b1', to: 'b1' }] }, RecipeError],
    ['connector with angle key', { format: RECIPE_FORMAT, version: 1, items: [{ id: 'b1', kind: 'shape', shape: 'rect' }, { id: 'b2', kind: 'shape', shape: 'rect' }, { kind: 'connector', from: 'b1', to: 'b2', angle: 10 }] }, RecipeError],
    ['connector unknown target', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'connector', from: 'a', to: 'b' }] }, RecipeError],
    ['svg missing svg', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'svg' }] }, RecipeError],
    ['empty svg', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>' }] }, RecipeError],
    ['svg with DOCTYPE', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'svg', svg: '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"/>' }] }, ImportError],
    ['unknown item kind', { format: RECIPE_FORMAT, version: 1, items: [{ kind: 'video' }] }, RecipeError],
  ])('rejects %s', async (_label, bad, Err) => {
    await expect(buildRecipe(bad, (s) => s)).rejects.toThrowError(Err);
  });

  it('rejects template when allowTemplate is false', async () => {
    await expect(
      buildRecipe({ format: RECIPE_FORMAT, version: RECIPE_VERSION, template: 'cover-panel' }, (s) => s, { allowTemplate: false }),
    ).rejects.toThrowError(RecipeError);
  });
});

describe('what a recipe draws', () => {
  const recipe = (items: unknown[]) => ({ format: RECIPE_FORMAT, version: RECIPE_VERSION, items });
  const resolve = (src: string) => src;

  it('keeps the look of a diagram, and fades it as a whole when the recipe sets an opacity', async () => {
    const sets = async (item: Record<string, unknown>) =>
      (await buildRecipe(recipe([{ kind: 'diagram', diagram: 'venn', ...item }]), resolve)).layers
        .filter((l) => l.name.startsWith('Conjunto'))
        .map((l) => l.object.opacity);
    expect(await sets({})).toEqual([0.6, 0.6]); // the overlap stays visible, as with Formas → Esquemas
    expect(await sets({ opacity: 0.5 })).toEqual([0.3, 0.3]);
  });

  it('draws a dotted outline with round caps, like the editor', async () => {
    const project = await buildRecipe(recipe([{ kind: 'shape', shape: 'rect', lineStyle: 'dotted' }, { kind: 'shape', shape: 'rect', lineStyle: 'dashed' }]), resolve);
    expect(project.layers.map((l) => l.object.strokeLineCap)).toEqual(['round', 'butt']);
  });

  it('refuses an image larger than the limit for imported images', async () => {
    const wide = document.createElement('canvas');
    wide.width = 8193;
    wide.height = 1;
    await expect(buildRecipe(recipe([{ kind: 'image', src: wide.toDataURL('image/png') }]), resolve)).rejects.toThrow(/máximo es 8192 px/);
  });

  it('refuses a .tonga project with a remote image nested in a clip path', async () => {
    const project = newProject(100, 100);
    project.layers.push({ id: 'a', type: 'rect', name: 'x', visible: true, locked: false, object: { type: 'Rect', width: 10, height: 10, clipPath: { type: 'Image', src: 'https://evil.invalid/x.png' } } });
    await expect(buildRecipe(project, resolve)).rejects.toThrow(/origen no permitido/);
  });

  it('keeps the text of a rotated shape on it when the recipe is appended', async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    const editor = new Editor(document.getElementById('c') as HTMLCanvasElement, async (src) => src);
    await editor.open(newProject(800, 600));
    const built = await buildRecipe(
      recipe([{ id: 'a', kind: 'shape', shape: 'rect', x: 600, y: 450, width: 200, height: 120, angle: 30, text: 'Hola' }]),
      resolve,
      { defaultSize: editor.size, allowTemplate: false },
    );
    await editor.appendLayers(built.layers);
    const text = editor.toProject().layers.find((l) => l.type === 'text');
    expect(text?.object.left).toBeCloseTo(600, 0);
    expect(text?.object.top).toBeCloseTo(450, 0);
  });
});
