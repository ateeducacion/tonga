import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '../src/assets/catalog';
import { createTongaApi, installTongaApi, type TongaHost } from '../src/agent/api';
import { Editor } from '../src/canvas/editor';
import { buildRecipe, RECIPE_FORMAT, RECIPE_VERSION } from '../src/canvas/recipe';
import { UserError } from '../src/errors';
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

function makeHarness(confirm = true) {
  document.body.innerHTML = '<canvas id="c"></canvas>';
  const editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
  const spies = {
    applyRecipe: vi.fn(async (input: unknown, opts: { mode: 'replace' | 'append' }) => {
      const proj = await buildRecipe(
        input,
        (s) => s,
        opts.mode === 'append' ? { defaultSize: editor.size, allowTemplate: false } : {},
      );
      if (opts.mode === 'append') {
        const layerIds = await editor.appendLayers(proj.layers);
        return { applied: true, layerIds };
      }
      if (!confirm) return { applied: false, layerIds: [] };
      await editor.replace(proj);
      return { applied: true, layerIds: proj.layers.map((l) => l.id) };
    }),
    exportBlob: vi.fn(async (format: string, opts: { scale: number; quality: number; transparent: boolean }) =>
      new Blob([JSON.stringify({ format, ...opts })], { type: 'application/octet-stream' })),
  };

  const host: TongaHost = {
    version: '2.3.14',
    getProject: () => editor.toProject(),
    loadCatalog: async () => SAMPLE_CATALOG,
    applyRecipe: spies.applyRecipe,
    exportBlob: spies.exportBlob,
  };

  return { editor, host, spies, api: createTongaApi(host) };
}

describe('agent programmatic API', () => {
  let ctx: ReturnType<typeof makeHarness>;

  beforeEach(async () => {
    ctx = makeHarness();
    await ctx.editor.open(newProject(1123, 794));
  });

  it('exposes frozen metadata, WebMCP-aligned tool descriptors, and defensive copies', async () => {
    const { api } = ctx;
    expect(Object.isFrozen(api)).toBe(true);
    expect(api.version).toBe('2.3.14');

    const caps = api.getCapabilities();
    expect(caps.recipeFormat).toBe(RECIPE_FORMAT);
    expect(caps.templates.length).toBeGreaterThanOrEqual(4);
    expect(caps.diagrams.length).toBeGreaterThanOrEqual(6);
    expect(caps.shapes.length).toBeGreaterThanOrEqual(20);
    expect(caps.fonts.classroom.some((f) => f.family === 'Atkinson Hyperlegible')).toBe(true);
    expect(caps.exportFormats).toContain('elpx');
    expect(caps.tools.find((t) => t.name === 'tonga.apply_recipe')?.annotations.consequentialHint).toBe(true);

    // Mutating returned copies does not alter internal state.
    (caps.canvasPresets['16:9'] as { width: number }).width = 1;
    expect(api.getCapabilities().canvasPresets['16:9'].width).toBe(1920);

    const hits = await api.searchLibrary('abubilla');
    expect(hits).toHaveLength(1);
    hits[0]!.title = 'Mutated';
    expect((await api.searchLibrary('abubilla'))[0]?.title).toBe('Abubilla');

    expect(await api.searchLibrary('', 'aves', 1)).toHaveLength(1);
    expect(await api.searchLibrary('canario', 'aves', Number.NaN)).toHaveLength(1);

    const snap = api.getProject();
    snap.title = 'Mutated';
    expect(api.getProject().title).toBe('');
  });

  it('applies recipes in replace/append modes, exports blobs, and installs window.tonga only', async () => {
    const { api, spies } = ctx;
    const recipe = { format: RECIPE_FORMAT, version: RECIPE_VERSION, items: [{ id: 't1', kind: 'text', text: 'Uno' }] };
    expect(await api.applyRecipe(recipe)).toEqual({ applied: true, layerIds: ['t1'] });
    expect(spies.applyRecipe).toHaveBeenCalledWith(recipe, { mode: 'replace' });

    const appended = await api.applyRecipe(recipe, { mode: 'append' });
    expect(appended.applied).toBe(true);
    expect(appended.layerIds).toHaveLength(1);
    expect(appended.layerIds[0]).not.toBe('t1');

    const cancelled = makeHarness(false);
    await cancelled.editor.open(newProject(800, 600));
    expect(await cancelled.api.applyRecipe(recipe)).toEqual({ applied: false, layerIds: [] });

    await api.exportBlob('svg', { transparent: true, scale: 8, quality: 2 });
    expect(spies.exportBlob).toHaveBeenCalledWith('svg', { scale: 4, quality: 1, transparent: true });
    await api.exportBlob('png');
    expect(spies.exportBlob).toHaveBeenCalledWith('png', { scale: 1, quality: 0.92, transparent: false });

    const fakeWin = {} as Window & Record<string, unknown>;
    installTongaApi(api, fakeWin);
    expect(fakeWin.tonga).toBe(api);
    expect(Object.keys(fakeWin)).toEqual(['tonga']);
  });

  it('rejects invalid calls asynchronously with UserError', async () => {
    const { api } = ctx;
    await expect(api.searchLibrary(123 as never)).rejects.toThrowError(UserError);
    await expect(api.applyRecipe({}, 'bad' as never)).rejects.toThrowError(UserError);
    await expect(api.applyRecipe({}, { extra: true } as never)).rejects.toThrowError(UserError);
    await expect(api.applyRecipe({}, { mode: 'merge' as never })).rejects.toThrowError(UserError);
    await expect(api.exportBlob('bmp' as never)).rejects.toThrowError(UserError);
    await expect(api.exportBlob('png', 'bad' as never)).rejects.toThrowError(UserError);
    await expect(api.exportBlob('png', { extra: true } as never)).rejects.toThrowError(UserError);
    await expect(api.exportBlob('png', { transparent: 'yes' as never })).rejects.toThrowError(UserError);
  });
});
