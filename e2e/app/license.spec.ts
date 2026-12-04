// Licence badge (2.4): the drawing is marked with an official Creative Commons badge from inside Tonga.
import { readFile } from 'node:fs/promises';
import { expect, layers, newDrawing, test } from './fixtures';

test('a licence badge is added in the corner, swapped for another, and travels to eXeLearning', async ({ page }) => {
  await newDrawing(page);
  await page.getByRole('button', { name: 'Añadir sello de licencia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sello de licencia' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(7);
  await expect(dialog.getByRole('radio', { name: /CC BY-SA 4\.0/ })).toBeChecked(); // Tonga's own licence by default
  for (const img of await dialog.locator('img').all()) expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);

  await dialog.getByRole('radio', { name: /CC BY-NC-SA 4\.0/ }).check();
  await expect(dialog.getByRole('link', { name: 'Qué permite esta licencia' })).toHaveAttribute('href', /by-nc-sa\/4\.0/);
  await dialog.getByRole('button', { name: 'Añadir al dibujo' }).click();
  await expect(dialog).toBeHidden();
  await expect(layers(page)).toHaveText(['Sello de licencia']);

  // A second choice replaces the badge instead of adding another; the dialog remembers the licence.
  await page.getByRole('button', { name: 'Añadir sello de licencia' }).click();
  await expect(dialog.getByRole('radio', { name: /CC BY-NC-SA 4\.0/ })).toBeChecked();
  await dialog.getByRole('radio', { name: /Dominio público \(CC0\)/ }).check();
  await dialog.getByRole('button', { name: 'Añadir al dibujo' }).click();
  await expect(layers(page)).toHaveText(['Sello de licencia']);

  await page.getByRole('button', { name: 'Exportar' }).click();
  const exportDlg = page.getByRole('dialog', { name: 'Exportar' });
  await exportDlg.getByLabel('eXeLearning', { exact: true }).check();
  const pending = page.waitForEvent('download');
  await exportDlg.getByRole('button', { name: 'Descargar' }).click();
  const elpx = (await readFile(await (await pending).path())).toString('latin1');
  expect(elpx).toContain('<key>pp_license</key><value>creative commons: cc0 1.0</value>');
  expect(elpx).toContain('content/resources/imagen-1.svg'); // the badge itself, as a package file
});
