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

describe('what a recipe compiles to', () => {
  // On the default A4 landscape canvas (1123×794) a recipe "unit" is round(794 / 4) = 199 px.
  const recipe = (items: unknown[], extra: Record<string, unknown> = {}) => ({ format: RECIPE_FORMAT, version: RECIPE_VERSION, items, ...extra });
  const build = (items: unknown[], extra?: Record<string, unknown>) => buildRecipe(recipe(items, extra), (s) => s);
  const svg = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}"/></svg>`;

  it('gives a bare text the default look, centred on the canvas', async () => {
    const [layer] = (await build([{ kind: 'text', text: 'Hola' }])).layers;
    expect(layer).toMatchObject({ id: 'r1', name: 'Texto 1', visible: true, locked: false });
    expect(layer?.object).toMatchObject({
      type: 'Textbox', text: 'Hola', left: 561.5, top: 397, width: 398, fontSize: 50, fontFamily: 'Arial', fill: '#1f2937',
      fontWeight: 'normal', fontStyle: 'normal', underline: false, textAlign: 'center', opacity: 1, angle: 0, shadow: null,
    });
  });

  it('applies every text property of the recipe', async () => {
    const [layer] = (await build([{
      kind: 'text', text: 'Hola', name: '  Título  ', x: 10, y: 20, width: 300, fontSize: 40, fontFamily: '  Verdana  ', fill: '#12615a',
      bold: true, italic: true, underline: true, textAlign: 'right', opacity: 0.5, angle: 45, visible: false, locked: true,
      shadow: { color: '#123456', blur: 3, offsetX: -2, offsetY: 7 },
    }])).layers;
    expect(layer).toMatchObject({ name: 'Título', visible: false, locked: true });
    expect(layer?.object).toMatchObject({
      left: 10, top: 20, width: 300, fontSize: 40, fontFamily: 'Verdana', fill: '#12615a', fontWeight: 'bold', fontStyle: 'italic',
      underline: true, textAlign: 'right', opacity: 0.5, angle: 45, shadow: { color: '#123456', blur: 3, offsetX: -2, offsetY: 7 },
    });
  });

  it('cuts long texts, names and titles', async () => {
    const project = await build([{ kind: 'text', text: 'x'.repeat(10_001), name: 'n'.repeat(201) }], { title: 't'.repeat(201) });
    expect(project.title).toHaveLength(200);
    expect(project.layers[0]?.name).toHaveLength(200);
    expect(project.layers[0]?.object.text).toHaveLength(10_000);
    expect((await build([{ kind: 'text', text: 'a', name: '   ' }])).layers[0]?.name).toBe('Texto 1');
  });

  it('fills in a default shadow', async () => {
    const [layer] = (await build([{ kind: 'text', text: 'a', shadow: {} }])).layers;
    expect(layer?.object.shadow).toMatchObject({ color: '#1f2937', blur: 12, offsetX: 4, offsetY: 6 });
  });

  it('gives shapes their default stroke, and lines and open shapes a thicker stroke and no fill', async () => {
    const layers = (await build([{ kind: 'shape', shape: 'rect' }, { kind: 'shape', shape: 'line' }, { kind: 'shape', shape: 'arrowLine' }])).layers;
    expect(layers.map((l) => l.name)).toEqual(['Rectángulo', 'Línea', 'Línea con flecha']);
    expect(layers[0]?.object).toMatchObject({ left: 561.5, top: 397, width: 199, height: 199, stroke: '#1f2937', strokeWidth: 2, fill: '#f28c28', strokeLineCap: 'butt' });
    expect(layers[1]?.object).toMatchObject({ stroke: '#1f2937', strokeWidth: 4, fill: null });
    expect(layers[2]?.object).toMatchObject({ stroke: '#1f2937', strokeWidth: 4, fill: null });
  });

  it('applies the shape size, stroke, dashes, fill and gradient', async () => {
    const layers = (await build([
      { kind: 'shape', shape: 'rect', width: 100, height: 50, stroke: '#123456', strokeWidth: 5, lineStyle: 'dashed', fill: '#abcdef' },
      { kind: 'shape', shape: 'rect', stroke: null, fill: null },
      { kind: 'shape', shape: 'rect', fill: { from: '#000000', to: '#ffffff', direction: 'vertical' } },
      { kind: 'shape', shape: 'rect', fill: 'transparent', lineStyle: 'solid' },
    ])).layers;
    expect(layers[0]?.object).toMatchObject({ width: 100, height: 50, stroke: '#123456', strokeWidth: 5, fill: '#abcdef' });
    expect(layers[0]?.object.strokeDashArray).toEqual(expect.arrayContaining([expect.any(Number)]));
    expect(layers[1]?.object).toMatchObject({ stroke: null, fill: null });
    expect(layers[2]?.object.fill).toMatchObject({ type: 'linear', colorStops: expect.arrayContaining([expect.objectContaining({ color: '#000000' })]) });
    expect(layers[3]?.object.fill).toBeNull();
    expect(layers[3]?.object.strokeDashArray ?? null).toBeNull();
  });

  it('puts the text of a shape inside it, sharing its visibility and lock', async () => {
    const layers = (await build([{ kind: 'shape', shape: 'rect', text: 'Dentro', visible: false, locked: true }])).layers;
    expect(layers.map((l) => [l.id, l.name, l.visible, l.locked])).toEqual([['r1', 'Rectángulo', false, true], ['r2', 'Texto de Rectángulo', false, true]]);
    // 80 % of the shape and its stroke, (199 + 2) × 0.8; letters of round(min(199 / 5, 199 / 6)).
    expect(layers[1]?.object).toMatchObject({ text: 'Dentro', attachedTo: 'r1', left: 561.5, top: 397, width: 160.8, fontSize: 33, fontFamily: 'Arial', fill: '#1f2937' });
    const styled = (await build([{ kind: 'shape', shape: 'rect', text: 'Dentro', textColor: '#ff0000', fontSize: 20, fontFamily: 'Verdana' }])).layers[1];
    expect(styled?.object).toMatchObject({ fill: '#ff0000', fontSize: 20, fontFamily: 'Verdana' });
  });

  it('puts no text in an empty label, a line or an open shape', async () => {
    const layers = (await build([
      { kind: 'shape', shape: 'rect', text: '' },
      { kind: 'shape', shape: 'line', text: 'a' },
      { kind: 'shape', shape: 'arrowLine', text: 'a' },
    ])).layers;
    expect(layers.map((l) => l.type)).not.toContain('text');
  });

  it('skips the ids the recipe already uses when it names items itself', async () => {
    const layers = (await build([{ kind: 'text', text: 'a' }, { id: 'r1', kind: 'text', text: 'b' }, { kind: 'text', text: 'c' }])).layers;
    expect(layers.map((l) => l.id)).toEqual(['r2', 'r1', 'r3']);
  });

  it('builds QR codes with the default size and a transparent or coloured background', async () => {
    const layers = (await build([
      { kind: 'qr', text: 'Hola' },
      { kind: 'qr', text: 'Hola', size: 64, background: '' },
      { kind: 'qr', text: 'Hola', background: 'transparent' },
    ])).layers;
    expect(layers.map((l) => l.name)).toEqual(['Código QR', 'Código QR', 'Código QR']);
    expect(layers[0]?.object).toMatchObject({ left: 561.5, top: 397, width: 199, height: 199 });
    expect(layers[1]?.object).toMatchObject({ width: 64, height: 64 });
    // The first part of a QR is its background.
    const background = (l: (typeof layers)[number] | undefined) => (l?.object.objects as Record<string, unknown>[])[0]?.fill;
    expect(layers.map(background)).toEqual(['#ffffff', 'transparent', 'transparent']);
  });

  it('places a diagram centred on its point, with every part sharing its flags', async () => {
    const layers = (await build([{ kind: 'diagram', diagram: 'venn', x: 400, y: 300, width: 200, height: 100, visible: false, locked: true }])).layers;
    expect(layers.length).toBeGreaterThan(2);
    expect(layers.every((l) => !l.visible && l.locked)).toBe(true);
    expect(new Set(layers.map((l) => l.id)).size).toBe(layers.length);
    const lefts = layers.map((l) => l.object.left as number);
    const tops = layers.map((l) => l.object.top as number);
    expect(Math.min(...lefts)).toBeGreaterThanOrEqual(300);
    expect(Math.max(...lefts)).toBeLessThanOrEqual(500);
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(250);
    expect(Math.max(...tops)).toBeLessThanOrEqual(350);
    expect((await build([{ kind: 'diagram', diagram: 'venn', x: 400, y: 300, width: 200, height: 100 }, { kind: 'diagram', diagram: 'venn' }])).layers.every((l) => l.visible && !l.locked)).toBe(true);
  });

  it('draws a connector under the items it joins, with its default stroke and arrow', async () => {
    const layers = (await build([{ id: 'a', kind: 'shape', shape: 'rect', x: 100 }, { id: 'b', kind: 'shape', shape: 'rect', x: 600 }, { kind: 'connector', from: 'a', to: 'b' }])).layers;
    expect(layers.map((l) => l.id)).toEqual(['r1', 'a', 'b']);
    expect(layers[0]).toMatchObject({ name: 'Conector', visible: true, locked: false });
    expect(layers[0]?.object).toMatchObject({ connectFrom: 'a', connectTo: 'b', connectArrow: true, stroke: '#1f2937', strokeWidth: 3, strokeLineCap: 'round' });
    expect(layers[0]?.object.strokeDashArray ?? null).toBeNull();
    const styled = (await build([
      { id: 'a', kind: 'shape', shape: 'rect' }, { id: 'b', kind: 'shape', shape: 'rect' },
      { kind: 'connector', from: 'b', to: 'a', arrow: false, stroke: '#ff0000', strokeWidth: 6, lineStyle: 'dotted', name: 'Une', visible: false, locked: true, opacity: 0.4 },
    ])).layers[0];
    expect(styled).toMatchObject({ name: 'Une', visible: false, locked: true });
    expect(styled?.object).toMatchObject({ connectFrom: 'b', connectTo: 'a', connectArrow: false, stroke: '#ff0000', strokeWidth: 6, opacity: 0.4 });
    expect(styled?.object.strokeDashArray).toEqual(expect.arrayContaining([expect.any(Number)]));
  });

  it('refuses a connector to an item that comes later in the recipe', async () => {
    await expect(build([{ id: 'a', kind: 'shape', shape: 'rect' }, { kind: 'connector', from: 'a', to: 'b' }, { id: 'b', kind: 'shape', shape: 'rect' }])).rejects.toThrow(/no existe todavía/);
  });

  it('scales an SVG to the size asked, keeping its proportions when only one side is given', async () => {
    const scales = (await build([
      { kind: 'svg', svg: svg(100, 50) },
      { kind: 'svg', svg: svg(100, 50), height: 25 },
      { kind: 'svg', svg: svg(100, 50), width: 400 },
      { kind: 'svg', svg: svg(100, 50), width: 300, height: 30 },
      // Too big: fitted into 80 % of the canvas, min(898.4 / 2000, 635.2 / 1000).
      { kind: 'svg', svg: svg(2000, 1000) },
      { kind: 'svg', svg: svg(1000, 2000) },
    ])).layers.map((l) => [l.object.scaleX, l.object.scaleY]);
    expect(scales).toEqual([[1, 1], [0.5, 0.5], [4, 4], [3, 0.6], [0.4492, 0.4492], [0.3176, 0.3176]]);
  });

  it('places an SVG where the recipe says', async () => {
    expect((await build([{ kind: 'svg', svg: svg(10, 10), x: 30, y: 40 }])).layers[0]?.object).toMatchObject({ left: 30, top: 40 });
  });

  it('scales an image and names it after its position', async () => {
    const png = samplePngDataUrl(); // 24×16
    const layers = (await build([{ kind: 'text', text: 'a' }, { kind: 'image', src: png, x: 5, y: 6, width: 48 }])).layers;
    expect(layers[1]).toMatchObject({ name: 'Imagen 2' });
    expect(layers[1]?.object).toMatchObject({ left: 5, top: 6, scaleX: 2, scaleY: 2 });
  });

  it('accepts exactly the maximum number of items', async () => {
    const items = Array.from({ length: MAX_RECIPE_ITEMS }, () => ({ kind: 'text', text: 'x' }));
    expect((await build(items)).layers).toHaveLength(MAX_RECIPE_ITEMS);
  });

  it('keeps the letters of a low shape small, and its text visible and unlocked by default', async () => {
    const layers = (await build([{ kind: 'shape', shape: 'rect', height: 50, text: 'x'.repeat(10_001) }])).layers;
    // round(min(50 / 5, 199 / 6)) = 10, raised to the minimum of 14.
    expect(layers[1]).toMatchObject({ visible: true, locked: false });
    expect(layers[1]?.object).toMatchObject({ fontSize: 14 });
    expect(layers[1]?.object.text).toHaveLength(10_000);
  });

  it('trims the text of a QR code and cuts a long font name', async () => {
    const layers = (await build([{ kind: 'qr', text: '  Hola  ' }, { kind: 'text', text: 'a', fontFamily: ` ${'f'.repeat(81)} ` }])).layers;
    expect(layers[0]?.object.qr).toBe('Hola');
    expect(layers[1]?.object.fontFamily).toBe('f'.repeat(80));
  });

  it('builds a QR code with the chosen module and corner shapes, and refuses an unknown one', async () => {
    const layers = (await build([{ kind: 'qr', text: 'Hola', modules: 'dots', corners: 'circular' }])).layers;
    expect(layers[0]?.object).toMatchObject({ qrModules: 'dots', qrCorners: 'circular' });
    await expect(build([{ kind: 'qr', text: 'Hola', modules: 'triangles' }])).rejects.toThrow(/forma de los módulos/);
    await expect(build([{ kind: 'qr', text: 'Hola', corners: 'stars' }])).rejects.toThrow(/forma de las esquinas/);
  });

  it('builds a QR code with the chosen error-correction level, defaults to M, and refuses an unknown one', async () => {
    const q = (await build([{ kind: 'qr', text: 'Hola', ecc: 'Q' }])).layers;
    expect(q[0]?.object).toMatchObject({ qrEcc: 'Q' });
    const m = (await build([{ kind: 'qr', text: 'Hola' }])).layers;
    expect((m[0]?.object as { qrEcc?: string }).qrEcc).toBeUndefined(); // M is the default and is not stored
    await expect(build([{ kind: 'qr', text: 'Hola', ecc: 'Z' }])).rejects.toThrow(/corrección de errores/);
  });

  it('embeds a centre image in a QR code and refuses an unsafe source', async () => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const url = c.toDataURL('image/png');
    const [layer] = (await build([{ kind: 'qr', text: 'Hola', image: url }])).layers;
    expect(layer?.object.qrImage).toBe(url);
    expect((layer?.object as { objects?: unknown[] }).objects).toHaveLength(4); // light, modules, backing, image
    await expect(build([{ kind: 'qr', text: 'Hola', image: 'https://tracker.invalid/x.png' }])).rejects.toThrow(/origen no permitido/);
  });

  it('says when a recipe is not valid JSON', async () => {
    await expect(buildRecipe('{bad', (s) => s)).rejects.toThrow(/no es un JSON válido/);
  });

  it('accepts the limits of numbers, canvas sides and versions, and refuses just past them', async () => {
    const ok = [
      { kind: 'text', text: 'a', opacity: 0 }, { kind: 'text', text: 'a', opacity: 1 },
      { kind: 'text', text: 'a', x: -1e5, y: 1e5 }, { kind: 'text', text: 'a', fontSize: 6 }, { kind: 'text', text: 'a', fontSize: 500 },
    ];
    expect((await build(ok)).layers).toHaveLength(ok.length);
    for (const bad of [
      { kind: 'text', text: 'a', opacity: -0.01 }, { kind: 'text', text: 'a', x: -1e5 - 1 }, { kind: 'text', text: 'a', y: 1e5 + 1 },
      { kind: 'text', text: 'a', x: Number.NaN }, { kind: 'text', text: 'a', fontSize: 5 }, { kind: 'text', text: 'a', fontSize: 501 },
      { kind: 'text', text: 'a', angle: '0' },
    ]) await expect(build([bad]), JSON.stringify(bad)).rejects.toThrow(/no es válido/);
    expect((await build([], { canvas: { width: 1, height: 8192 } })).canvas).toMatchObject({ width: 1, height: 8192 });
    for (const canvas of [{ width: 0 }, { height: 8193 }, { width: 10.5 }, { preset: 3 }]) {
      await expect(build([], { canvas }), JSON.stringify(canvas)).rejects.toThrow(RecipeError);
    }
    expect((await build([], { canvas: { preset: 'a4-portrait', width: 500 } })).canvas).toMatchObject({ width: 500, height: 1123 });
    await expect(buildRecipe({ format: RECIPE_FORMAT, version: 1.5 }, (s) => s)).rejects.toThrow(/versión de la receta/);
    await expect(buildRecipe({ format: RECIPE_FORMAT, version: 2 }, (s) => s)).rejects.toThrow(/más nueva/);
  });

  it('names the problem in each validation message', async () => {
    const cases: [unknown[], RegExp][] = [
      [[{ kind: 'text', text: 'a', bold: 1 }], /«bold» debe ser booleano/],
      [[{ kind: 'text', text: 'a', name: 1 }], /«name» debe ser texto/],
      [[{ kind: 'text', text: 'a', fontFamily: 1 }], /tipografía/],
      [[{ kind: 'text', text: 'a', textAlign: 1 }], /alineación/],
      [[{ kind: 'shape', shape: 'rect', lineStyle: 1 }], /estilo de línea/],
      [[{ kind: 'text', text: 'a', fill: 1 }], /«color de texto» debe tener formato/],
      [[{ kind: 'shape', shape: 'rect', fill: { from: 'red', to: '#ffffff', direction: 'vertical' } }], /degradado de relleno/],
      [[{ kind: 'shape', shape: 'rect', fill: { from: '#000000', to: 'red', direction: 'vertical' } }], /degradado de relleno/],
      [[{ kind: 'shape', shape: 'rect', fill: { from: '#000000', to: '#ffffff' } }], /relleno indicado/],
      [[{ kind: 'shape', shape: 'rect', fill: { from: '#000000', direction: 'vertical' } }], /relleno indicado/],
      [[{ kind: 'shape', shape: 'rect', fill: { to: '#000000', direction: 'vertical' } }], /relleno indicado/],
      [[{ kind: 'text', text: 'a', shadow: { blur: 101 } }], /desenfoque de sombra/],
      [[{ kind: 'text', text: 'a', unknown: 1 }], /Propiedad desconocida «unknown» en el elemento 1/],
      [[{ kind: 1 }], /elemento 1 no tiene un tipo válido/],
      [[{ kind: 'toString' }], /Tipo de elemento desconocido: «toString»/],
      [[{ id: 7, kind: 'text', text: 'a' }], /elemento 1 no tiene un id válido/],
      [[{ id: 'x'.repeat(65), kind: 'text', text: 'a' }], /id válido/],
      [[{ kind: 'qr', text: 'a', size: 31 }], /«size»/],
      [[{ kind: 'shape', shape: 'rect', width: 3 }], /«width»/],
      [[{ kind: 'connector', from: 'a' }], /«from» y «to»/],
      [[{ kind: 'image', src: 1 }], /origen no permitido/],
    ];
    for (const [items, message] of cases) await expect(build(items), String(message)).rejects.toThrow(message);
    await expect(buildRecipe(['not a recipe'], (s) => s)).rejects.toThrow(/objeto JSON/);
    await expect(buildRecipe({ format: RECIPE_FORMAT, version: 1, template: 'cover-panel' }, (s) => s, { allowTemplate: true })).resolves.toBeDefined();
  });
});
