import { beforeEach, describe, expect, it } from 'vitest';
import { Editor } from '../src/canvas/editor';
import { newProject } from '../src/project/schema';
import { renderInspector, type InspectorActions } from '../src/ui/inspector';

const actions: InspectorActions = {
  resizeCanvas: () => {},
  setBackground: () => {},
  pickQrImage: () => Promise.resolve(null),
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('QR error-correction selector when the change is rejected', () => {
  let editor: Editor;

  beforeEach(async () => {
    document.body.innerHTML =
      '<canvas id="c"></canvas><form id="inspector"></form><div id="toasts"></div><div id="status"></div>';
    editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
    await editor.open(newProject(800, 600));
  });

  it('shows a warning, puts the selector back to the QR level and keeps the original QR', async () => {
    // A code in M whose text does not fit the higher level H (1600 bytes in UTF-8).
    const text = 'ñ'.repeat(800);
    editor.addQr(text);
    editor.select([editor.layers()[0]?.id ?? '']);
    renderInspector(editor, actions);

    const sel = document.querySelector<HTMLSelectElement>('#inspector select[name="qrEcc"]');
    expect(sel?.value).toBe('M'); // the chosen level before the attempt

    // The browser changes the control to H before the handler runs; the change is then rejected.
    sel!.focus();
    sel!.value = 'H';
    sel!.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();

    expect(document.querySelector('#toasts .toast.error')).not.toBeNull(); // the person is warned
    expect(document.querySelector<HTMLSelectElement>('#inspector select[name="qrEcc"]')?.value).toBe('M'); // back to the real level
    expect(editor.inspect()?.qr).toMatchObject({ text, ecc: 'M' }); // the QR is untouched
  });

  it('applies a level that does fit, leaving the selector on the new level', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    renderInspector(editor, actions);

    const sel = document.querySelector<HTMLSelectElement>('#inspector select[name="qrEcc"]');
    sel!.focus();
    sel!.value = 'Q';
    sel!.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();

    expect(document.querySelector('#toasts .toast.error')).toBeNull(); // no warning
    expect(editor.inspect()?.qr).toMatchObject({ ecc: 'Q' });
    expect(document.querySelector<HTMLSelectElement>('#inspector select[name="qrEcc"]')?.value).toBe('Q');
  });
});
