import type { Page } from '@playwright/test';
import type jsQR from 'jsqr';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { createCanvas } from '@napi-rs/canvas';
import { expect, newDrawing, test } from './fixtures';

const text = 'https://example.org';

test.beforeEach(async ({ page }) => {
  await newDrawing(page);
  await page.addScriptTag({ path: 'node_modules/jsqr/dist/jsQR.js' });
  await page.getByRole('button', { name: 'Añadir código QR' }).click();
  await page.locator('#dlg-qr input').fill(text);
  await page.locator('#dlg-qr button[value="generate"]').click();
});

async function scan(page: Page, format: 'png' | 'svg' | 'pdf', logo = false): Promise<void> {
  await page.locator('[data-action="export"]').click();
  const dialog = page.locator('#dlg-export');
  await dialog.locator(`input[value="${format}"]`).check();
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Descargar' }).click();
  const download = await pending;
  let bytes: Buffer = await readFile(await download.path());
  if (format === 'pdf') {
    // Tonga prints one JPEG on the A4 page. Decode the actual image stream, not the editor preview.
    const match = /\/DCTDecode \/Length (\d+) >>\nstream\n/.exec(bytes.toString('latin1'));
    if (!match) throw new Error('Missing PDF image stream');
    const start = match.index + match[0].length;
    bytes = bytes.subarray(start, start + Number(match[1]));
  }
  if (logo && format === 'svg') expect(bytes.toString()).toMatch(/<image\b[^>]*href="data:image\//);
  if (logo && format === 'svg') {
    // Open the file as a document so nested SVG images finish painting before sampling.
    const viewer = await page.context().newPage();
    const url = new URL('/download.svg', page.url()).href;
    await viewer.route(url, (route) => route.fulfill({ contentType: 'image/svg+xml', body: bytes }));
    await viewer.goto(url);
    bytes = await viewer.locator('svg').first().screenshot();
    await viewer.close();
    format = 'png';
  }
  const mime = { pdf: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' }[format];
  const result = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    const w = canvas.width = img.naturalWidth;
    const h = canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Missing canvas context');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const decode = (window as unknown as Window & { jsQR: typeof jsQR }).jsQR;
    const code = decode(ctx.getImageData(0, 0, w, h).data, w, h);
    return { data: code?.data, centre: Array.from(ctx.getImageData(w / 2, h / 2, 1, 1).data) };
  }, `data:${mime};base64,${bytes.toString('base64')}`);
  expect(result.data).toBe(text);
  if (logo) expect(result.centre).toEqual([255, 0, 0, 255]);
}

for (const mark of ['none', 'frame-solid', 'frame-dotted', 'angle']) {
  test(`QR with ${mark} scans after download (#123)`, async ({ page }) => {
    const select = page.locator('#inspector select[name="qrMark"]');
    await select.selectOption(mark);
    await expect(select).toHaveValue(mark);
    for (const format of ['png', 'svg', 'pdf'] as const) await scan(page, format);
  });
}

for (const type of ['png', 'svg']) {
  test(`QR with a ${type} logo stays self-contained and readable (#121)`, async ({ page }) => {
    const canvas = createCanvas(64, 64);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, 64, 64);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="red"/></svg>';
    const inspector = page.locator('#inspector');
    const file = {
      name: `logo.${type}`,
      mimeType: type === 'png' ? 'image/png' : 'image/svg+xml',
      buffer: type === 'png' ? canvas.toBuffer('image/png') : Buffer.from(svg),
    };
    await inspector.locator('input[type="file"]').setInputFiles(file);
    const remove = inspector.getByRole('button', { name: 'Quitar', exact: true });
    await expect(remove).toBeVisible();
    await remove.click();
    await expect(remove).toBeHidden();
    await inspector.locator('input[type="file"]').setInputFiles(file);
    await expect(remove).toBeVisible();
    await scan(page, 'png', true);
    await scan(page, 'svg', true);
  });
}
