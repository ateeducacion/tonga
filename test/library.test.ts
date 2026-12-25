import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Library } from '../src/ui/library';
import type { Catalog } from '../src/assets/catalog';

const catalog: Catalog = {
  version: 1,
  categories: [{ id: 'fauna', title: 'Fauna', collections: ['aves'] }],
  collections: [{ id: 'aves', title: 'Aves', category: 'fauna' }],
  assets: [
    { id: 'aves/aguila.png', title: 'Águila', description: 'Un águila real planea sobre el risco', collection: 'aves', category: 'fauna', file: 'repositorios/aves/aguila.png', thumbnail: 'repositorios/aves/thumbnails/aguila.png', background: false, license: 'CC-BY-SA-4.0', creator: 'Gobierno de Canarias', source: '' },
    { id: 'aves/canario.png', title: 'Canario', collection: 'aves', category: 'fauna', file: 'repositorios/aves/canario.png', thumbnail: 'repositorios/aves/thumbnails/canario.png', background: false, license: 'CC-BY-SA-4.0', creator: 'Gobierno de Canarias', source: '' },
  ],
};

const MARKUP = `
  <dialog id="dlg-library">
    <input id="library-search" />
    <select id="library-collection"></select>
    <p id="library-count"></p>
    <div id="library-grid" role="listbox" tabindex="0"></div>
    <p id="library-desc" hidden></p>
    <p id="library-selected"></p>
    <button id="library-as-bg"></button>
    <button id="library-add"></button>
    <button data-close></button>
  </dialog>`;

const click = (el: Element): boolean => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('library description (accessible text) (#138)', () => {
  beforeEach(() => {
    document.body.innerHTML = MARKUP;
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    Element.prototype.scrollIntoView = () => {};
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => catalog })) as unknown as typeof fetch);
  });

  it('shows the description at the foot and ties it to the active option with aria-describedby', async () => {
    const lib = new Library('catalog.json', { add: async () => {}, setBackground: async () => {} });
    await lib.open();
    const desc = document.getElementById('library-desc') as HTMLElement;

    // Águila has a description: it shows at the foot and the option points at it.
    click(document.getElementById('asset-0') as Element);
    expect(desc.hidden).toBe(false);
    expect(desc.textContent).toBe('Un águila real planea sobre el risco');
    expect(document.getElementById('asset-0')?.getAttribute('aria-describedby')).toBe('library-desc');
    // The thumbnail keeps alt="" so a screen reader does not read the name twice.
    expect(document.querySelector('#asset-0 img')?.getAttribute('alt')).toBe('');

    // Canario has none: the foot hides and no option is described.
    click(document.getElementById('asset-1') as Element);
    expect(desc.hidden).toBe(true);
    expect(desc.textContent).toBe('');
    expect(document.getElementById('asset-1')?.getAttribute('aria-describedby')).toBeNull();
    expect(document.getElementById('asset-0')?.getAttribute('aria-describedby')).toBeNull();
  });
});
