// Programmatic AI / WebMCP-aligned API: window.tonga, recipes, confirmation, undo, atomic errors and hostile inputs.
import { expect, layers, test } from './fixtures';

test('exposes frozen window.tonga after start, applies recipes with confirmation/undo, appends on 16:9 and exports', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('dialog', { name: 'Nuevo dibujo' })).toBeVisible();

  const meta = await page.evaluate(async () => {
    const t = window.tonga;
    if (!t) throw new Error('window.tonga missing');
    const hits = await t.searchLibrary('abubilla');
    return {
      frozen: Object.isFrozen(t),
      apiKeys: Object.keys(t).sort(),
      caps: t.getCapabilities(),
      firstHit: hits[0]?.file ?? '',
    };
  });

  expect(meta.frozen).toBe(true);
  expect(meta.apiKeys).toEqual(['applyRecipe', 'exportBlob', 'getCapabilities', 'getProject', 'searchLibrary', 'version']);
  expect(meta.caps.recipeFormat).toBe('tonga-recipe');
  expect(meta.caps.tools.map((tool) => tool.name)).toContain('tonga.apply_recipe');
  expect(meta.firstHit).toBe('repositorios/aves/Abubilla.png');

  const firstResult = await page.evaluate(async () => {
    return window.tonga!.applyRecipe({
      format: 'tonga-recipe',
      version: 1,
      title: 'Primera ficha',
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

  expect(firstResult).toEqual({ applied: true, layerIds: ['t1', 'link', 'ave', 'card', expect.any(String), 'qr'] });
  await expect(page.getByRole('dialog', { name: 'Nuevo dibujo' })).toBeHidden();
  await expect(page).toHaveTitle(/Primera ficha/);
  await expect(layers(page)).toHaveText(['QR', 'Texto de Ficha', 'Ficha', 'Abubilla', 'Conector', 'Texto 1']);

  // Append on 16:9 places omitted coordinates at the active canvas centre (960, 540) and returns new layerIds.
  const appended = await page.evaluate(async () => {
    const res = await window.tonga!.applyRecipe(
      { format: 'tonga-recipe', version: 1, items: [{ id: 'ave', kind: 'text', text: 'Extra 16:9', name: 'Extra' }] },
      { mode: 'append' },
    );
    const layer = window.tonga!.getProject().layers.find((l) => l.id === res.layerIds[0]);
    return { res, left: layer?.object.left, top: layer?.object.top };
  });
  expect(appended.res.applied).toBe(true);
  expect(appended.res.layerIds[0]).not.toBe('ave');
  expect(appended.left).toBe(960);
  expect(appended.top).toBe(540);
  await expect(layers(page)).toHaveText(['Extra', 'QR', 'Texto de Ficha', 'Ficha', 'Abubilla', 'Conector', 'Texto 1']);

  // Replacing while dirty prompts for confirmation; cancelling keeps the current drawing intact.
  const replacePromise = page.evaluate(() =>
    window.tonga!.applyRecipe({
      format: 'tonga-recipe',
      version: 1,
      title: 'Segunda ficha',
      items: [{ kind: 'text', text: 'Reemplazo', name: 'Reemplazo' }],
    }),
  );
  const confirmDlg = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
  await expect(confirmDlg).toBeVisible();
  await confirmDlg.getByRole('button', { name: 'Cancelar' }).click();
  expect(await replacePromise).toEqual({ applied: false, layerIds: [] });
  await expect(page).toHaveTitle(/Primera ficha/);

  // Confirming replaces atomically; undoing restores both layers and document.title.
  const confirmPromise = page.evaluate(() =>
    window.tonga!.applyRecipe({
      format: 'tonga-recipe',
      version: 1,
      title: 'Segunda ficha',
      items: [{ kind: 'text', text: 'Reemplazo', name: 'Reemplazo' }],
    }),
  );
  await expect(confirmDlg).toBeVisible();
  await confirmDlg.getByRole('button', { name: 'Descartar y continuar' }).click();
  expect((await confirmPromise).applied).toBe(true);
  await expect(page).toHaveTitle(/Segunda ficha/);
  await expect(layers(page)).toHaveText(['Reemplazo']);

  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page).toHaveTitle(/Primera ficha/);
  await expect(layers(page)).toHaveText(['Extra', 'QR', 'Texto de Ficha', 'Ficha', 'Abubilla', 'Conector', 'Texto 1']);

  const exported = await page.evaluate(async () => {
    const svg = await window.tonga!.exportBlob('svg');
    const elpx = await window.tonga!.exportBlob('elpx');
    const tonga = await window.tonga!.exportBlob('tonga');
    return { svgText: await svg.text(), elpxSize: elpx.size, tongaText: await tonga.text() };
  });
  expect(exported.svgText).toContain('<svg');
  expect(exported.elpxSize).toBeGreaterThan(1000);
  expect(JSON.parse(exported.tongaText)).toMatchObject({ format: 'tonga', title: 'Primera ficha' });
});

test('keeps editor atomic on missing background image, interns data URLs and rejects hostile recipes', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('dialog', { name: 'Nuevo dibujo' })).toBeVisible();

  const baseInfo = await page.evaluate(async () => {
    const t = window.tonga!;
    const c = document.createElement('canvas');
    c.width = 20;
    c.height = 20;
    const png = c.toDataURL('image/png');

    await t.applyRecipe({
      format: 'tonga-recipe',
      version: 1,
      title: 'Base segura',
      items: [{ id: 'img', kind: 'image', src: png, name: 'Local' }],
    });
    const storedSrc = t.getProject().layers[0]?.object.src;
    const tongaBlob = await t.exportBlob('tonga');
    const tongaJson = JSON.parse(await tongaBlob.text()) as { title: string; assets?: Record<string, string> };
    return {
      storedSrc,
      hasEmbeddedAsset: Boolean(tongaJson.assets && Object.keys(tongaJson.assets).length === 1),
      tongaJson,
    };
  });

  expect(baseInfo.storedSrc).toMatch(/^asset:[0-9a-f]{64}$/);
  expect(baseInfo.hasEmbeddedAsset).toBe(true);

  // Confirm replacement with a broken background image: fails atomically without altering the drawing.
  const brokenPromise = page.evaluate(async () => {
    try {
      await window.tonga!.applyRecipe({
        format: 'tonga-recipe',
        version: 1,
        title: 'Rota',
        canvas: { background: { kind: 'image', src: 'data:image/png;base64,ZmFrZQ==' } },
        items: [{ kind: 'text', text: 'No debe quedar' }],
      });
      return '';
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
  });
  const confirmDlg = page.getByRole('dialog', { name: '¿Descartar los cambios?' });
  await expect(confirmDlg).toBeVisible();
  await confirmDlg.getByRole('button', { name: 'Descartar y continuar' }).click();
  expect(await brokenPromise).toBeTruthy();

  const hostile = await page.evaluate(async () => {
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

    let typoErr = '';
    try {
      await t.applyRecipe({
        format: 'tonga-recipe',
        version: 1,
        items: [{ kind: 'text', text: 'x', fontsize: 24 }],
      });
    } catch (err) {
      typoErr = err instanceof Error ? err.message : String(err);
    }

    return { remoteErr, typoErr, titleAfterErrors: t.getProject().title };
  });

  expect(hostile.remoteErr).toMatch(/origen no permitido/);
  expect(hostile.typoErr).toMatch(/Propiedad desconocida/);
  expect(hostile.titleAfterErrors).toBe('Base segura');
  await expect(layers(page)).toHaveText(['Local']);

  // Applying a .tonga v1 project with embedded assets imports its assets and opens cleanly.
  const reopenPromise = page.evaluate((proj) => window.tonga!.applyRecipe(proj), {
    ...baseInfo.tongaJson,
    title: 'Reabierto con assets',
  });
  await expect(confirmDlg).toBeVisible();
  await confirmDlg.getByRole('button', { name: 'Descartar y continuar' }).click();
  expect((await reopenPromise).applied).toBe(true);
  await expect(page).toHaveTitle(/Reabierto con assets/);
  await expect(layers(page)).toHaveText(['Local']);
});
