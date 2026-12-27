import { beforeEach, describe, expect, it } from 'vitest';
import { Editor } from '../src/canvas/editor';
import { newProject, parseProject, serializeProject } from '../src/project/schema';

// A tiny PNG data URL that FabricImage.fromURL can load in jsdom.
const dataUrl = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  return c.toDataURL('image/png');
};

describe('image accessible description (alt text)', () => {
  let editor: Editor;

  beforeEach(async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
    await editor.open(newProject(800, 600));
  });

  it('carries the description onto the layer and keeps it through saving and reopening', async () => {
    await editor.addImage(dataUrl(), 'Abubilla', 'Una abubilla posada en una rama');
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Una abubilla posada en una rama');
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]?.object.altText).toBe('Una abubilla posada en una rama');
    await editor.open(project);
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Una abubilla posada en una rama');
  });

  it('keeps the description through undo and redo', async () => {
    await editor.addImage(dataUrl(), 'Abubilla', 'Una abubilla posada en una rama');
    const id = editor.layers()[0]?.id ?? '';
    editor.select([id]);
    editor.setProps({ left: 120, top: 140 });
    await editor.undo(); // undo the move
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Una abubilla posada en una rama');
    await editor.undo(); // undo the add
    expect(editor.canvas.getObjects()).toHaveLength(0);
    await editor.redo(); // redo the add
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Una abubilla posada en una rama');
  });

  it('stores no description when the image has none, and never fills it with the file name', async () => {
    await editor.addImage(dataUrl(), 'Gorrión'); // a title but no description
    expect(editor.canvas.getObjects()[0]?.altText).toBeUndefined();
    const project = parseProject(serializeProject(editor.toProject()));
    expect((project.layers[0]?.object as { altText?: string }).altText).toBeUndefined();
    expect(project.layers[0]?.name).toBe('Gorrión'); // the name is the title, never used as a stand-in description
    // An older project (no altText) opens with the image untouched.
    await editor.open(project);
    expect(editor.canvas.getObjects()[0]?.altText).toBeUndefined();
  });
});

describe('editing an image description in Properties', () => {
  let editor: Editor;

  beforeEach(async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
    await editor.open(newProject(800, 600));
  });

  it('edits the description of the selected image, for uploaded images too', async () => {
    await editor.addImage(dataUrl(), 'Foto subida'); // an image with no description, as a teacher upload
    editor.select([editor.layers()[0]?.id ?? '']);
    expect(editor.inspect()?.image?.altText).toBe(''); // empty until written
    editor.setImageAltText('  Un gorrión en una rama  '); // trimmed on the way in
    expect(editor.inspect()?.image?.altText).toBe('Un gorrión en una rama');
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Un gorrión en una rama');
  });

  it('keeps the edited description through undo and redo and saving', async () => {
    await editor.addImage(dataUrl(), 'Foto');
    editor.select([editor.layers()[0]?.id ?? '']);
    editor.setImageAltText('Un gorrión en una rama');
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]?.object.altText).toBe('Un gorrión en una rama');
    await editor.undo();
    expect(editor.canvas.getObjects()[0]?.altText).toBeUndefined();
    await editor.redo();
    expect(editor.canvas.getObjects()[0]?.altText).toBe('Un gorrión en una rama');
  });

  it('clears the description when emptied, leaving it out of the project', async () => {
    await editor.addImage(dataUrl(), 'Foto');
    editor.select([editor.layers()[0]?.id ?? '']);
    editor.setImageAltText('Un gorrión');
    editor.setImageAltText('   '); // emptied
    expect(editor.canvas.getObjects()[0]?.altText).toBeUndefined();
    const project = parseProject(serializeProject(editor.toProject()));
    expect((project.layers[0]?.object as { altText?: string }).altText).toBeUndefined();
  });

  it('ignores the description setter when the selection is not a single image', async () => {
    editor.addShape('rect');
    editor.select([editor.layers()[0]?.id ?? '']);
    editor.setImageAltText('No debería aplicarse');
    expect(editor.canvas.getObjects()[0]?.altText).toBeUndefined();
    expect(editor.inspect()?.image).toBeUndefined();
  });
});
