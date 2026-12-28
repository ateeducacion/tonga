import { beforeEach, describe, expect, it } from 'vitest';
import { Circle, FabricImage, Group, Path, Rect } from 'fabric';
import { Editor } from '../src/canvas/editor';
import { makeQr, QR_MARK_MM, QR_MAX_LENGTH, QR_QUIET_ZONE, qrPathData, qrSide, readQr, type QrMark } from '../src/canvas/qr';
import { a4Layout } from '../src/export/pdf';
import { UserError } from '../src/errors';
import { newProject, parseProject, serializeProject, type Project } from '../src/project/schema';
import { smallestQrPrintCm, pdfQrSizeWarning } from '../src/export/pdf-size';

describe('qrPathData', () => {
  it('draws a version 1 code (21 modules) inside its quiet zone, finder pattern first', () => {
    const { d, size } = qrPathData('hola');
    expect(size).toBe(21 + 2 * QR_QUIET_ZONE);
    // The top-left finder pattern starts with a run of seven dark modules.
    expect(d.startsWith(`M${QR_QUIET_ZONE} ${QR_QUIET_ZONE}h7v1h-7z`)).toBe(true);
  });

  it('grows with the text and accepts accents', () => {
    expect(qrPathData('https://www3.gobiernodecanarias.org/medusa/ecoescuela/ate/canción').size).toBeGreaterThan(21 + 2 * QR_QUIET_ZONE);
  });

  it('rejects an empty or too long text with a message for the user', () => {
    expect(() => qrPathData('  ')).toThrow(UserError);
    expect(() => qrPathData('x'.repeat(QR_MAX_LENGTH + 1))).toThrow(/1000 caracteres/);
  });

  it('encodes a different matrix for each error-correction level, and M by default', () => {
    const text = 'https://www3.gobiernodecanarias.org/medusa';
    const l = qrPathData(text, 'L');
    const q = qrPathData(text, 'Q');
    const h = qrPathData(text, 'H');
    expect(qrPathData(text).d).toBe(qrPathData(text, 'M').d); // the default is M
    expect(new Set([l.d, q.d, h.d]).size).toBe(3); // each level is its own matrix
    expect(h.size).toBeGreaterThanOrEqual(l.size); // more redundancy needs at least as many modules
  });
});

describe('makeQr / readQr', () => {
  it('builds a square group of the given side that remembers its text and colours', () => {
    const qr = makeQr({ text: 'https://example.org', color: '#2563eb', background: '#ffffff' }, 200);
    expect(qr.width).toBeCloseTo(200);
    expect(qr.height).toBeCloseTo(200);
    expect(readQr(qr)).toEqual({ text: 'https://example.org', color: '#2563eb', background: '#ffffff', moduleShape: 'square', cornerShape: 'square', image: null, mark: 'none', ecc: 'M' });
  });

  it('leaves the background see-through when asked', () => {
    expect(readQr(makeQr({ text: 'a', color: '#000000', background: '' }, 100))?.background).toBe('transparent');
  });

  it('embeds a centre image, remembers its source and holds it to 10 % of the area', () => {
    const el = document.createElement('canvas');
    el.width = 64;
    el.height = 64;
    const photo = new FabricImage(el);
    const src = 'asset:0123456789abcdef';
    const qr = makeQr({ text: 'https://example.org', color: '#000000', background: '#ffffff', image: src }, 200, photo);
    const objects = qr.getObjects(); // light, modules, backing, image
    expect(objects).toHaveLength(4);
    expect(objects[3]).toBe(photo);
    expect(readQr(qr)?.image).toBe(src);
    const backing = objects[2];
    expect((backing?.width ?? 0) * (backing?.height ?? 0)).toBeLessThanOrEqual(200 * 200 * 0.1 + 1);
    expect((qr.toObject() as { qrImage?: string }).qrImage).toBe(src);
  });

  it('has no centre image by default', () => {
    expect(readQr(makeQr({ text: 'a', color: '#000000', background: '#fff' }, 100))?.image).toBeNull();
  });

  it('defaults to level M and keeps the project clean (no qrEcc stored)', () => {
    const qr = makeQr({ text: 'https://example.org', color: '#000000', background: '#fff' }, 200);
    expect(readQr(qr)?.ecc).toBe('M');
    expect((qr.toObject() as { qrEcc?: string }).qrEcc).toBeUndefined();
  });

  it('remembers the chosen level and encodes the matrix at that level', () => {
    const text = 'https://example.org';
    const qr = makeQr({ text, color: '#000000', background: '#fff', ecc: 'Q' }, 200);
    expect(readQr(qr)?.ecc).toBe('Q');
    expect((qr.toObject() as { qrEcc?: string }).qrEcc).toBe('Q');
    const modules = qr.getObjects()[1] as Path;
    expect(modules.path).toEqual(new Path(qrPathData(text, 'Q').d).path); // encoded at Q, not M
  });

  it('forces H while a centre image is present but keeps the chosen level to restore later', () => {
    const text = 'https://example.org';
    const el = document.createElement('canvas');
    el.width = 32;
    el.height = 32;
    const photo = new FabricImage(el);
    const qr = makeQr({ text, color: '#000000', background: '#fff', ecc: 'Q', image: 'asset:0123456789abcdef' }, 200, photo);
    expect(readQr(qr)?.ecc).toBe('Q'); // the choice is kept, not overwritten by the forced H
    const modules = qr.getObjects()[1] as Path;
    expect(modules.path).toEqual(new Path(qrPathData(text, 'H').d).path); // but the code is encoded at H
  });

  it('adds a caption under the code without widening the group, and remembers it', () => {
    const plain = makeQr({ text: 'https://example.org', color: '#000000', background: '#ffffff' }, 200);
    const withCaption = makeQr({ text: 'https://example.org', color: '#000000', background: '#ffffff', caption: 'Escanea para ver el vídeo' }, 200);
    expect(withCaption.getObjects()).toHaveLength(plain.getObjects().length + 1); // one Textbox more
    expect(Math.abs(withCaption.width - plain.width)).toBeLessThanOrEqual(2); // as wide as the code (bar rounding), never widened by the caption
    expect(withCaption.height).toBeGreaterThan(plain.height); // and taller, by the text below
    expect(readQr(withCaption)?.caption).toBe('Escanea para ver el vídeo');
  });

  it('wraps a long caption with no spaces so the group never widens, even across regenerations', () => {
    const plain = makeQr({ text: 'https://example.org', color: '#000000', background: '#ffffff' }, 200);
    const long = `https://ejemplo.org/recursos/${'a'.repeat(80)}`; // a long link with no spaces
    let side = 200;
    for (let i = 0; i < 3; i++) {
      const qr = makeQr({ text: 'https://example.org', color: '#000000', background: '#ffffff', caption: long }, side);
      expect(Math.abs(qr.width - plain.width)).toBeLessThanOrEqual(2); // wraps, never overflows the code's width
      side = qr.width; // the next regeneration uses the current width, as setQr does — it must not creep
    }
  });

  it('is null for anything that is not a QR code', () => {
    expect(readQr(new Group([]))).toBeNull();
    expect(readQr(undefined)).toBeNull();
  });
});

describe('Editor QR codes', () => {
  let editor: Editor;

  beforeEach(async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    editor = new Editor(document.getElementById('c') as HTMLCanvasElement, (s) => s);
    await editor.open(newProject(800, 600));
  });

  it('adds a selected QR code at the centre, dark on white', () => {
    editor.addQr('  https://example.org  ');
    const info = editor.inspect();
    expect(info).toMatchObject({ type: 'group', name: 'Código QR 1', x: 400, y: 300, qr: { text: 'https://example.org', color: '#1f2937', background: '#ffffff' } });
  });

  it('regenerates it with another link and colours, keeping place, size, layer and undo', async () => {
    editor.addShape('rect');
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    editor.setProps({ left: 120, top: 140, angle: 30 });
    editor.setSize(300, 300);
    const id = editor.inspect()?.ids[0];
    await editor.setQr({ text: 'https://example.org/a/much/longer/link/that/needs/more/modules', color: '#e11d48', background: 'transparent' });
    const info = editor.inspect();
    expect(info).toMatchObject({ ids: [id], name: 'Código QR 1', x: 120, y: 140, angle: 30, width: 300, height: 300 });
    expect(info?.qr).toEqual({ text: 'https://example.org/a/much/longer/link/that/needs/more/modules', color: '#e11d48', background: 'transparent', moduleShape: 'square', cornerShape: 'square', image: null, mark: 'none', ecc: 'M' });
    expect(editor.layers()[0]?.id).toBe(id); // still on top
    await editor.setQr({ color: '#16a34a' });
    expect(editor.inspect()?.qr).toMatchObject({ text: 'https://example.org/a/much/longer/link/that/needs/more/modules', color: '#16a34a' });
    await editor.undo();
    await editor.undo();
    expect(readQr(editor.canvas.getObjects()[1])?.text).toBe('https://example.org');
  });

  it('ignores setQr when nothing or something else is selected', () => {
    editor.addShape('rect');
    const before = serializeProject(editor.toProject());
    editor.setQr({ text: 'x' });
    editor.canvas.discardActiveObject();
    editor.setQr({ text: 'x' });
    expect(serializeProject(editor.toProject())).toBe(before);
  });

  it('survives saving and opening the project', async () => {
    editor.addQr('https://example.org');
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ type: 'group', object: { qr: 'https://example.org' } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr?.text).toBe('https://example.org');
  });

  it('changes the module and corner shapes and keeps them through save and open', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ moduleShape: 'dots', cornerShape: 'circular' });
    expect(editor.inspect()?.qr).toMatchObject({ moduleShape: 'dots', cornerShape: 'circular' });
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrModules: 'dots', qrCorners: 'circular' } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr).toMatchObject({ moduleShape: 'dots', cornerShape: 'circular' });
  });

  const dataUrl = () => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    return c.toDataURL('image/png');
  };

  it('puts a centre image, imposes square modules, keeps it when regenerating, and removes it', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ moduleShape: 'dots', cornerShape: 'circular' });
    const url = dataUrl();
    await editor.setQr({ image: url });
    expect(editor.inspect()?.qr).toMatchObject({ image: url, moduleShape: 'square', cornerShape: 'square' });
    await editor.setQr({ color: '#111827' }); // regenerating keeps the image
    expect(editor.inspect()?.qr?.image).toBe(url);
    await editor.setQr({ image: null });
    expect(editor.inspect()?.qr?.image).toBeNull();
  });

  it('keeps the error-correction level through saving and opening', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ ecc: 'Q' });
    expect(editor.inspect()?.qr?.ecc).toBe('Q');
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrEcc: 'Q' } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr?.ecc).toBe('Q');
  });

  it('with a logo the level becomes H and goes back to the choice when the logo is removed, even after reopening', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ ecc: 'Q' });
    await editor.setQr({ image: dataUrl() });
    // The stored choice stays Q even while the logo forces H.
    const text = editor.inspect()?.qr?.text ?? '';
    const withLogo = editor.canvas.getObjects()[0] as Group;
    expect(editor.inspect()?.qr?.ecc).toBe('Q');
    expect((withLogo.getObjects()[1] as Path).path).toEqual(new Path(qrPathData(text, 'H').d).path);
    // Save, reopen, then remove the logo: the effective level returns to Q.
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrEcc: 'Q' } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    await editor.setQr({ image: null });
    expect(editor.inspect()?.qr?.ecc).toBe('Q');
    const noLogo = editor.canvas.getObjects()[0] as Group;
    expect((noLogo.getObjects()[1] as Path).path).toEqual(new Path(qrPathData(text, 'Q').d).path);
  });

  it('keeps the centre image through saving and opening', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    const url = dataUrl();
    await editor.setQr({ image: url });
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrImage: url } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr?.image).toBe(url);
  });

  it('serialises overlapping image changes into one QR with the last change', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    const first = dataUrl();
    const other = document.createElement('canvas');
    other.width = 24;
    other.height = 24;
    const last = other.toDataURL('image/png'); // a different data URL from dataUrl()
    await Promise.all([editor.setQr({ image: first }), editor.setQr({ image: last })]);
    expect(editor.layers()).toHaveLength(1); // one layer, never two
    expect(editor.inspect()?.qr?.image).toBe(last); // and it keeps the last change
  });

  it('does not reinsert a QR deleted while its image is loading', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    const pending = editor.setQr({ image: dataUrl() });
    editor.removeSelected(); // delete the code before its image finishes loading
    await pending;
    expect(editor.layers()).toHaveLength(0); // it stays deleted
  });

  it('shows a caption under the code, keeps it through save and open, and removes it', async () => {
    const CAP = 'Escanea para ver el vídeo del volcán';
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ caption: CAP });
    expect(editor.inspect()?.qr?.caption).toBe(CAP);
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrCaption: CAP } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr?.caption).toBe(CAP);
    await editor.setQr({ caption: '' });
    expect(editor.inspect()?.qr?.caption).toBeUndefined();
  });

  it('adds a tactile mark, keeps it through save and open, and removes it', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    const plainWidth = editor.inspect()?.width ?? 0;
    await editor.setQr({ mark: 'frame-solid' });
    expect(editor.inspect()?.qr?.mark).toBe('frame-solid');
    expect(editor.inspect()?.width ?? 0).toBeGreaterThan(plainWidth); // the frame grows the group
    const project = parseProject(serializeProject(editor.toProject()));
    expect(project.layers[0]).toMatchObject({ object: { qrMark: 'frame-solid' } });
    await editor.open(project);
    editor.select([project.layers[0]?.id ?? '']);
    expect(editor.inspect()?.qr?.mark).toBe('frame-solid');
    await editor.setQr({ mark: 'angle' });
    expect(editor.inspect()?.qr?.mark).toBe('angle');
    expect(editor.inspect()?.width ?? 0).toBeGreaterThan(plainWidth); // the angle grows the group too
    await editor.setQr({ mark: 'none' });
    expect(editor.inspect()?.qr?.mark).toBe('none');
    expect(editor.inspect()?.width ?? 0).toBeCloseTo(plainWidth, 0); // back to the bare code
  });

  it('keeps a framed code the same size through repeated colour changes', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    await editor.setQr({ mark: 'frame-solid' });
    const framedWidth = editor.inspect()?.width ?? 0;
    await editor.setQr({ color: '#e11d48' });
    await editor.setQr({ color: '#16a34a' });
    await editor.setQr({ color: '#2563eb' });
    expect(editor.inspect()?.qr?.mark).toBe('frame-solid'); // still framed
    expect(editor.inspect()?.width ?? 0).toBeCloseTo(framedWidth, 0); // and no bigger than the first frame
  });

  it('keeps the PDF size warning when a tactile frame is added', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    editor.setSize(55, 55);
    const cm = smallestQrPrintCm(editor.toProject());
    expect(cm).toBeCloseTo(1.925, 2);
    expect(pdfQrSizeWarning(editor.toProject())).not.toBeNull();
    for (const mark of ['frame-solid', 'frame-dotted', 'angle'] as const) {
      await editor.setQr({ mark });
      expect(smallestQrPrintCm(editor.toProject())).toBeCloseTo(cm!, 2);
      expect(pdfQrSizeWarning(editor.toProject())).not.toBeNull();
    }
  });

  // The printed sizes of a mark, each paired with the real millimetres it should measure: a solid frame's
  // thickness, a dotted frame's dot diameter, or the angle's two arms (each 6 mm long and 1.5 mm thick).
  // They are the group's own sizes times its scale, so none must change when the code is resized.
  const markDims = (g: Group, mark: QrMark): { px: number; mm: number }[] => {
    const objs = g.getObjects();
    if (mark === 'frame-solid') {
      const frame = objs.find((o) => o instanceof Rect && o.fill === 'transparent' && !!o.stroke) as Rect;
      return [{ px: frame.strokeWidth * g.scaleX, mm: QR_MARK_MM.thickness }];
    }
    if (mark === 'frame-dotted') {
      const dot = objs.find((o) => o instanceof Circle) as Circle;
      return [{ px: 2 * dot.radius * g.scaleX, mm: QR_MARK_MM.dotDiameter }];
    }
    // The angle is two solid bars (the only non-square rects); each arm is `angleArm` long and `thickness` thick.
    const arms = objs.filter((o) => o instanceof Rect && Math.abs(o.width - o.height) > 1e-6) as Rect[];
    return arms.flatMap((b) => [
      { px: Math.max(b.width, b.height) * g.scaleX, mm: QR_MARK_MM.angleArm }, // arm length
      { px: Math.min(b.width, b.height) * g.scaleX, mm: QR_MARK_MM.thickness }, // arm thickness
    ]);
  };

  it('keeps the tactile mark at its real size when the code is resized in Properties (#123)', async () => {
    for (const mark of ['frame-solid', 'frame-dotted', 'angle'] as const) {
      editor.addQr('https://example.org');
      editor.select([editor.layers()[0]?.id ?? '']);
      await editor.setQr({ mark });
      let group = editor.canvas.getActiveObject() as Group;
      const before = markDims(group, mark);
      const codeBefore = qrSide(group) * group.scaleX;
      const width = editor.inspect()?.width ?? 0;

      editor.setSize(width / 2, width / 2); // halve it from the Properties size field

      group = editor.canvas.getActiveObject() as Group;
      expect(group.scaleX).toBeCloseTo(1, 6); // the size lives in the code's side, not a group scale
      expect(group.scaleY).toBeCloseTo(1, 6);
      const after = markDims(group, mark);
      after.forEach((d, i) => expect(d.px).toBeCloseTo(before[i]!.px, 3)); // every size (both arms, for the angle) keeps its real millimetres
      expect(qrSide(group) * group.scaleX).toBeLessThan(codeBefore); // and the code itself did shrink
      expect(editor.inspect()?.qr?.mark).toBe(mark); // still marked

      editor.removeSelected();
    }
  });

  it('keeps the tactile mark at its real size when the code is resized with the drag handles (#123)', async () => {
    const drags = [
      { scaleX: 0.5, scaleY: 0.5 }, // corner handle: both axes
      { scaleX: 0.5, scaleY: 1 }, // side handle: only the x axis
      { scaleX: 1, scaleY: 0.5 }, // side handle: only the y axis
    ];
    for (const mark of ['frame-solid', 'frame-dotted', 'angle'] as const) {
      for (const drag of drags) {
        editor.addQr('https://example.org');
        editor.select([editor.layers()[0]?.id ?? '']);
        await editor.setQr({ mark });
        let group = editor.canvas.getActiveObject() as Group;
        const before = markDims(group, mark);
        const codeBefore = qrSide(group) * group.scaleX;

        // A drag handle scales the whole group; Fabric then fires object:modified on release.
        group.set(drag);
        editor.canvas.fire('object:modified', { target: group });

        group = editor.canvas.getActiveObject() as Group;
        expect(group.scaleX).toBeCloseTo(1, 6); // the size is baked into the code, not left as a group scale
        expect(group.scaleY).toBeCloseTo(1, 6);
        expect(group.width).toBeCloseTo(group.height, 6); // the code stays square, even from a side handle
        const after = markDims(group, mark);
        after.forEach((d, i) => expect(d.px).toBeCloseTo(before[i]!.px, 3)); // the mark (both arms, for the angle) keeps its real millimetres
        expect(qrSide(group) * group.scaleX).toBeLessThan(codeBefore); // and the code itself did shrink
        expect(readQr(group)?.mark).toBe(mark);
        editor.removeSelected();
      }
    }
  });

  it('keeps the tactile mark at its real millimetres when the canvas is resized (#123)', async () => {
    const pxPerMm = (w: number, h: number) => 72 / 25.4 / (a4Layout(w, h).box[2] / w);
    for (const mark of ['frame-solid', 'frame-dotted', 'angle'] as const) {
      editor.addQr('https://example.org');
      editor.select([editor.layers()[0]?.id ?? '']);
      await editor.setQr({ mark });
      let group = editor.canvas.getActiveObject() as Group;
      const sideBefore = qrSide(group);
      const ppmBefore = pxPerMm(editor.size.width, editor.size.height);
      markDims(group, mark).forEach((d) => expect(d.px / ppmBefore).toBeCloseTo(d.mm, 2)); // each size starts at its nominal mm (6 mm / 1.5 mm for the angle's arms)

      await editor.resizeCanvas(600, 600); // a bigger canvas changes the A4 fit, so px-per-mm changes

      group = editor.canvas.getObjects().find((o) => o instanceof Group && readQr(o)) as Group;
      expect(qrSide(group)).toBeCloseTo(sideBefore, 6); // the code keeps its own pixel side
      const ppmAfter = pxPerMm(editor.size.width, editor.size.height);
      markDims(group, mark).forEach((d) => expect(d.px / ppmAfter).toBeCloseTo(d.mm, 2)); // and each still measures its real millimetres
      editor.removeSelected();
    }
  });

  it('keeps the centre image when a QR with one is resized in Properties (#123)', async () => {
    editor.addQr('https://example.org');
    editor.select([editor.layers()[0]?.id ?? '']);
    const url = dataUrl();
    await editor.setQr({ image: url });
    const width = editor.inspect()?.width ?? 0;

    editor.setSize(width / 2, width / 2); // resize from the Properties size field

    const group = editor.canvas.getActiveObject() as Group;
    expect(group.scaleX).toBeCloseTo(1, 6); // size baked into the code, not a group scale
    expect(editor.inspect()?.qr?.image).toBe(url); // the centre image survives the resize
    expect(group.getObjects().some((o) => o instanceof FabricImage)).toBe(true);
  });
});

describe('smallestQrPrintCm edge cases', () => {
  const qrProject = (object: Record<string, unknown>, w = 800, h = 600): Project =>
    ({
      format: 'tonga', version: 1, title: '',
      canvas: { width: w, height: h, background: { kind: 'transparent' } },
      layers: [{ id: 'a', type: 'group', name: 'QR', visible: true, locked: false, object }],
    }) as unknown as Project;

  it('falls back to the group width when the code has no background square', () => {
    // No `objects` array means no light square to read, so it uses the group width instead.
    const cm = smallestQrPrintCm(qrProject({ qr: 'https://example.org', width: 120, scaleX: 1 }));
    expect(cm).not.toBeNull();
    expect(cm as number).toBeGreaterThan(0);
  });

  it('returns null when the canvas has no size', () => {
    expect(smallestQrPrintCm(qrProject({ qr: 'x', width: 120 }, 0, 0))).toBeNull();
  });
});
