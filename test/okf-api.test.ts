import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '../src/assets/catalog';
import { Editor } from '../src/canvas/editor';
import { buildRecipe, RECIPE_FORMAT, RECIPE_VERSION } from '../src/canvas/recipe';
import { UserError } from '../src/errors';
import { createTongaApi, installTongaApi, OKF_VERSION, type TongaHost } from '../src/okf/api';
import { newProject } from '../src/project/schema';

const SAMPLE_CATALOG: Catalog = {
  version: 1,
  categories: [{ id: 'fauna', title: 'Fauna', collections: ['aves'] }],
  collections: [{ id: 'aves', title: 'Aves', category: 'fauna' }],
  assets: [
    {
      id: 'aves/Abubilla.png',
      title: 'Abubilla',
      collection: 'aves',
      category: 'fauna',
      file: 'repositorios/aves/Abubilla.png',
      thumbnail: 'repositorios/aves/thumbnails/Abubilla.png',
      background: false,
      license: 'CC-BY-SA-4.0',
      creator: 'Gobierno de Canarias',
      source: 'https://example.invalid',
    },
    {
      id: 'aves/Canario.png',
      title: 'Canario',
      collection: 'aves',
      category: 'fauna',
      file: 'repositorios/aves/Canario.png',
      thumbnail: 'repositorios/aves/thumbnails/Canario.png',
      background: false,
      license: 'CC-BY-SA-4.0',
      creator: 'Gobierno de Canarias',
      source: 'https://example.invalid',
    },
  ],
};

function makeHarness() {
  document.body.innerHTML = '<canvas id="c"></canvas>';
  const editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
  const spies = {
    applyRecipe: vi.fn(async (input: unknown, opts: { mode: 'replace' | 'append' }) => {
      const proj = await buildRecipe(input);
      if (opts.mode === 'append') await editor.appendLayers(proj.layers);
      else await editor.replace(proj);
    }),
    openProject: vi.fn(async (p) => editor.open(p)),
    addImage: vi.fn(async (canonical: string, name?: string) => {
      editor.addShape('rect');
      const id = editor.selected()[0]?.id ?? null;
      if (id && name) editor.rename(id, `${name} (${canonical})`);
      return id;
    }),
    renderPreviewDataUrl: vi.fn((maxSide: number) => `data:image/png;base64,preview-${maxSide}`),
    exportBlob: vi.fn(async (format: string, opts: { scale: number; quality: number; transparent: boolean }) =>
      new Blob([JSON.stringify({ format, ...opts })], { type: 'application/octet-stream' })),
  };

  const host: TongaHost = {
    version: '2.3.14',
    getProject: () => editor.toProject(),
    getLayers: () => editor.layers(),
    getSelection: () => editor.inspect(),
    getCanvasInfo: () => ({
      ...editor.size,
      background: editor.currentBackground,
      title: editor.toProject().title,
      zoom: editor.zoomLevel,
      canUndo: editor.canUndo,
      canRedo: editor.canRedo,
    }),
    loadCatalog: async () => SAMPLE_CATALOG,
    applyRecipe: spies.applyRecipe,
    openProject: spies.openProject,
    addText: async (text) => {
      editor.addText(text);
      return editor.selected()[0]?.id ?? null;
    },
    addShape: async (kind) => {
      editor.addShape(kind);
      return editor.selected()[0]?.id ?? null;
    },
    addImage: spies.addImage,
    addQr: async (text) => {
      editor.addQr(text);
      return editor.selected()[0]?.id ?? null;
    },
    addDiagram: async (kind) => {
      editor.addDiagram(kind);
      return editor.selected().map((o) => o.id ?? '').filter(Boolean);
    },
    connect: async (fromId, toId, arrow) => {
      editor.select([fromId, toId]);
      return editor.connect(arrow);
    },
    select: async (ids) => editor.select(ids),
    updateSelection: async (props) => editor.setProps(props),
    renameLayer: async (id, name) => editor.rename(id, name),
    setVisible: async (id, visible) => editor.setVisible(id, visible),
    setLocked: async (id, locked) => editor.setLocked(id, locked),
    removeSelected: async () => editor.removeSelected(),
    setBackground: async (bg) => editor.setBackground(bg),
    resizeCanvas: async (w, h) => editor.resizeCanvas(w, h),
    undo: async () => editor.undo(),
    redo: async () => editor.redo(),
    renderPreviewDataUrl: spies.renderPreviewDataUrl,
    exportBlob: spies.exportBlob,
  };

  return { editor, host, spies, api: createTongaApi(host) };
}

describe('OKF programmatic API', () => {
  let ctx: ReturnType<typeof makeHarness>;

  beforeEach(async () => {
    ctx = makeHarness();
    await ctx.editor.open(newProject(1123, 794));
  });

  it('exposes frozen metadata, capabilities and catalogue queries', async () => {
    const { api } = ctx;
    expect(Object.isFrozen(api)).toBe(true);
    expect(api.version).toBe('2.3.14');
    expect(api.okfVersion).toBe(OKF_VERSION);

    const caps = api.getCapabilities();
    expect(caps.recipeFormat).toBe(RECIPE_FORMAT);
    expect(caps.templates.length).toBeGreaterThanOrEqual(4);
    expect(caps.diagrams.length).toBeGreaterThanOrEqual(6);
    expect(caps.shapes.length).toBeGreaterThanOrEqual(20);
    expect(caps.fonts.classroom.some((f) => f.family === 'Atkinson Hyperlegible')).toBe(true);
    expect(caps.exportFormats).toContain('elpx');

    expect(await api.getCatalogSummary()).toEqual({
      categories: SAMPLE_CATALOG.categories,
      collections: SAMPLE_CATALOG.collections,
      totalAssets: 2,
    });
    expect(await api.searchLibrary('abubilla')).toHaveLength(1);
    expect(await api.searchLibrary('', 'aves', 1)).toHaveLength(1);
    expect(await api.searchLibrary('canario', 'aves', Number.NaN)).toHaveLength(1);
  });

  it('creates, updates, connects, undoes/redoes and exports layers', async () => {
    const { api, spies } = ctx;
    const tId = await api.addText('Hola aula');
    const sId = await api.addShape('roundRect');
    const qId = await api.addQr('https://ateeducacion.github.io/tonga/');
    const img1 = await api.addLibraryImage('aves/Abubilla.png');
    const img2 = await api.addLibraryImage('repositorios/aves/Canario.png', 'Canario');
    expect([tId, sId, qId, img1, img2].every(Boolean)).toBe(true);
    expect(spies.addImage).toHaveBeenCalledWith('repositorios/aves/Abubilla.png', 'Abubilla');
    expect(spies.addImage).toHaveBeenCalledWith('repositorios/aves/Canario.png', 'Canario');

    const diagIds = await api.addDiagram('venn');
    expect(diagIds.length).toBeGreaterThan(2);

    expect(await api.connect(tId!, sId!)).toBe(true);
    await api.select([tId!]);
    await api.updateSelection({
      left: 300, top: 250, angle: 10, opacity: 0.9, fill: '#12615a', stroke: null,
      strokeWidth: 2, text: 'Editado', fontSize: 32, fontFamily: 'Atkinson Hyperlegible',
      fontWeight: 'bold', fontStyle: 'italic', underline: true, textAlign: 'left',
    });
    expect(api.getSelection()).toMatchObject({ fill: '#12615a', angle: 10, opacity: 0.9 });

    await api.renameLayer(tId!, 'Título');
    await api.setVisible(tId!, false);
    await api.setLocked(tId!, true);
    expect(api.getLayers().find((l) => l.id === tId)).toMatchObject({ name: 'Título', visible: false, locked: true });

    await api.setBackground({ kind: 'color', color: '#ffffff' });
    await api.setBackground({ kind: 'transparent' });
    await api.resizeCanvas(1280, 720);
    expect(api.getCanvasInfo()).toMatchObject({ width: 1280, height: 720, canUndo: true });

    await api.select([qId!]);
    await api.removeSelected();
    await api.undo();
    await api.redo();
    expect(api.getProject().layers.some((l) => l.id === qId)).toBe(false);

    expect(api.renderPreviewDataUrl()).toBe('data:image/png;base64,preview-800');
    expect(api.renderPreviewDataUrl({ maxSide: 5000 })).toBe('data:image/png;base64,preview-2048');
    await api.exportBlob('svg', { transparent: true, scale: 8, quality: 2 });
    expect(spies.exportBlob).toHaveBeenCalledWith('svg', { scale: 4, quality: 1, transparent: true });
    await api.exportBlob('png');
    expect(spies.exportBlob).toHaveBeenCalledWith('png', { scale: 1, quality: 0.92, transparent: false });
  });

  it('applies recipes, opens validated projects and installs window globals', async () => {
    const { api, spies } = ctx;
    const recipe = { format: RECIPE_FORMAT, version: RECIPE_VERSION, items: [{ kind: 'text', text: 'Uno' }] };
    await api.applyRecipe(recipe);
    expect(spies.applyRecipe).toHaveBeenCalledWith(recipe, { mode: 'replace' });
    await api.applyRecipe(recipe, { mode: 'append' });
    expect(spies.applyRecipe).toHaveBeenCalledWith(recipe, { mode: 'append' });

    const proj = newProject(500, 400);
    await api.openProject(JSON.stringify(proj));
    await api.openProject(proj);
    expect(spies.openProject).toHaveBeenCalledTimes(2);

    const fakeWin = {} as Window;
    installTongaApi(api, fakeWin);
    expect(fakeWin.tonga).toBe(api);
    await fakeWin.applyOkfProjectConfig?.(recipe);
    expect(spies.applyRecipe).toHaveBeenLastCalledWith(recipe, { mode: 'replace' });
  });

  it('validates all arguments and rejects unsafe or invalid calls with UserError', async () => {
    const { api } = ctx;
    await expect(api.searchLibrary(123 as never)).rejects.toThrowError(UserError);
    await expect(api.applyRecipe({}, { mode: 'merge' as never })).rejects.toThrowError(UserError);
    expect(() => api.addShape('octagon' as never)).toThrowError(UserError);
    await expect(api.addLibraryImage('')).rejects.toThrowError(UserError);
    await expect(api.addLibraryImage('https://evil.invalid/a.png')).rejects.toThrowError(UserError);
    expect(() => api.addDiagram('pie' as never)).toThrowError(UserError);
    expect(() => api.connect('a', 'a')).toThrowError(UserError);
    expect(() => api.select(['ok', 123 as never])).toThrowError(UserError);
    expect(() => api.updateSelection('bad' as never)).toThrowError(UserError);
    expect(() => api.updateSelection({})).toThrowError(UserError);
    expect(() => api.updateSelection({ unknown: 1 })).toThrowError(UserError);
    expect(() => api.updateSelection({ opacity: '1' })).toThrowError(UserError);
    expect(() => api.updateSelection({ opacity: 2 })).toThrowError(UserError);
    expect(() => api.updateSelection({ strokeWidth: 300 })).toThrowError(UserError);
    expect(() => api.updateSelection({ fontSize: 2 })).toThrowError(UserError);
    expect(() => api.updateSelection({ fill: 'red' })).toThrowError(UserError);
    expect(() => api.updateSelection({ underline: 'yes' })).toThrowError(UserError);
    expect(() => api.updateSelection({ textAlign: 'justify' })).toThrowError(UserError);
    expect(() => api.updateSelection({ text: 123 })).toThrowError(UserError);
    expect(() => api.setBackground('blue' as never)).toThrowError(UserError);
    expect(() => api.setBackground({ kind: 'image', src: 'https://evil.invalid/bg.png' })).toThrowError(UserError);
    expect(() => api.resizeCanvas(0, 100)).toThrowError(UserError);
    expect(() => api.exportBlob('bmp' as never)).toThrowError(UserError);
  });
});
