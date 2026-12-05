// Programmatic AI / OKF API: window.tonga, recipes, catalogue search, exports and hostile inputs.
import { expect, layers, test } from './fixtures';

test('exposes frozen window.tonga API, queries catalogue, applies recipe, exports and undoes', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('dialog', { name: 'Nuevo dibujo' })).toBeVisible();

  const meta = await page.evaluate(async () => {
    const t = window.tonga;
    if (!t) throw new Error('window.tonga missing');
    const summary = await t.getCatalogSummary();
    const hits = await t.searchLibrary('abubilla');
    return {
      frozen: Object.isFrozen(t),
      hasAlias: typeof window.applyOkfProjectConfig === 'function',
      caps: t.getCapabilities(),
      totalAssets: summary.totalAssets,
      firstHit: hits[0]?.file ?? '',
    };
  });

  expect(meta.frozen).toBe(true);
  expect(meta.hasAlias).toBe(true);
  expect(meta.caps.recipeFormat).toBe('tonga-recipe');
  expect(meta.totalAssets).toBeGreaterThan(1000);
  expect(meta.firstHit).toBe('repositorios/aves/Abubilla.png');

  await page.evaluate(async () => {
    await window.applyOkfProjectConfig!({
      format: 'tonga-recipe',
      version: 1,
      title: 'Aves de Canarias',
      canvas: { preset: '16:9', background: { kind: 'color', color: '#fbf3e9' } },
      items: [
        { id: 't1', kind: 'text', text: 'La abubilla', x: 960, y: 120, fontSize: 64, fontFamily: 'Atkinson Hyperlegible', bold: true, fill: '#12615a' },
        { id: 'ave', kind: 'image', src: 'repositorios/aves/Abubilla.png', x: 520, y: 540, width: 420, name: 'Abubilla' },
        { id: 'card', kind: 'shape', shape: 'roundRect', x: 1320, y: 540, width: 640, height: 320, fill: '#ffffff', stroke: '#12615a', text: 'Ave característica de Canarias', name: 'Ficha' },
        { id: 'link', kind: 'connector', from: 'ave', to: 'card', arrow: true, name: 'Conector' },
        { id: 'qr', kind: 'qr', text: 'https://ateeducacion.github.io/tonga/', x: 1740, y: 900, size: 160, name: 'QR' },
      ],
    });
  });

  await expect(page.getByRole('dialog', { name: 'Nuevo dibujo' })).toBeHidden();
  await expect(layers(page)).toHaveText(['QR', 'Texto de Ficha', 'Ficha', 'Abubilla', 'Conector', 'Texto 1']);

  const output = await page.evaluate(async () => {
    const t = window.tonga!;
    const preview = t.renderPreviewDataUrl({ maxSide: 400 });
    const svg = await t.exportBlob('svg');
    const elpx = await t.exportBlob('elpx');
    await t.applyRecipe({ format: 'tonga-recipe', version: 1, items: [{ kind: 'text', text: 'Extra', name: 'Extra' }] }, { mode: 'append' });
    return { preview, svgText: await svg.text(), elpxSize: elpx.size, countAfterAppend: t.getLayers().length };
  });

  expect(output.preview).toMatch(/^data:image\/png;base64,/);
  expect(output.svgText).toContain('<svg');
  expect(output.elpxSize).toBeGreaterThan(1000);
  expect(output.countAfterAppend).toBe(7);

  await page.evaluate(() => window.tonga!.undo());
  await expect(layers(page)).toHaveText(['QR', 'Texto de Ficha', 'Ficha', 'Abubilla', 'Conector', 'Texto 1']);
});

test('rejects hostile recipe inputs cleanly without network requests or console errors', async ({ page }) => {
  await page.goto('./');
  const results = await page.evaluate(async () => {
    const t = window.tonga!;
    let remoteErr = '';
    try {
      await t.applyRecipe({
        format: 'tonga-recipe',
        version: 1,
        items: [{ kind: 'image', src: 'https://evil.invalid/tracker.png' }],
      });
    } catch (err) {
      remoteErr = err instanceof Error ? err.message : String(err);
    }

    await t.applyRecipe({
      format: 'tonga-recipe',
      version: 1,
      items: [{
        kind: 'svg',
        name: 'Saneado',
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><script>alert(1)</script><image href="https://tracker.invalid/x.png" width="10" height="10"/><rect width="60" height="60" fill="#12615a"/></svg>',
      }],
    });
    const svgOut = await (await t.exportBlob('svg')).text();
    return { remoteErr, hasScript: /script/i.test(svgOut), hasTracker: svgOut.includes('tracker.invalid') };
  });

  expect(results.remoteErr).toMatch(/origen no permitido/);
  expect(results.hasScript).toBe(false);
  expect(results.hasTracker).toBe(false);
  await expect(layers(page)).toHaveText(['Saneado']);
});
