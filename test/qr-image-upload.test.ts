// @vitest-environment node
// An uploaded QR logo is validated before it is stored (#121). A file that is not a usable image is
// rejected and never written to the asset store, so the previous code (and its logo) is kept.
import { describe, expect, it, vi } from 'vitest';
import { importImageAsset } from '../src/import/load';
import * as store from '../src/persistence/store';

describe('importImageAsset (#121)', () => {
  it('rejects a file that is not an image and never stores it', async () => {
    const put = vi.spyOn(store, 'putAsset');
    const file = new File(['esto no es una imagen'], 'notas.txt', { type: 'text/plain' });
    await expect(importImageAsset(file)).rejects.toThrow(/no admitido/i);
    expect(put).not.toHaveBeenCalled();
    put.mockRestore();
  });

  it('rejects an empty file and never stores it', async () => {
    const put = vi.spyOn(store, 'putAsset');
    await expect(importImageAsset(new File([], 'logo.png'))).rejects.toThrow(/vac[íi]o/i);
    expect(put).not.toHaveBeenCalled();
    put.mockRestore();
  });

  it('rejects a file over the byte limit and never stores it', async () => {
    const put = vi.spyOn(store, 'putAsset');
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]); // PNG magic, tiny body
    const file = new File([png], 'enorme.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: 101 * 1024 * 1024 }); // claims 101 MB, over the 100 MB cap
    await expect(importImageAsset(file)).rejects.toThrow(/pesa más de/i);
    expect(put).not.toHaveBeenCalled();
    put.mockRestore();
  });
});
