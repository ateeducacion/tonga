import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { BADGE_NAME, Editor } from '../src/canvas/editor';
import { contentXml } from '../src/export/elpx';
import { isLicenseId, licenseById, LICENSES } from '../src/project/licenses';
import { newProject, parseProject, serializeProject } from '../src/project/schema';

// Badges are drawn as plain PNGs of their real size (120 × 42), so the editor can load them in jsdom.
function badgeDataUrl(width = 120, height = 42): string {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  return el.toDataURL();
}

describe('licence list', () => {
  it('has one official badge in the library for every licence, and a deed for every CC tool', () => {
    expect(LICENSES).toHaveLength(7);
    for (const l of LICENSES) {
      const svg = readFileSync(l.badge, 'utf8');
      expect(svg).toMatch(/<svg\b[^>]*width="\d+"[^>]*height="\d+"/); // intrinsic size, so canvases can draw it
      expect(svg).not.toMatch(/<script|\bon\w+=|href="https?:/i); // nothing Tonga's own SVG import would reject
      expect(l.exe).not.toBe('');
    }
    expect(LICENSES.filter((l) => !l.url.startsWith('https://creativecommons.org/'))).toEqual([]);
  });

  it('recognises its own ids only', () => {
    expect(isLicenseId('cc-by-sa-4.0')).toBe(true);
    expect(isLicenseId('cc-by-sa-3.0')).toBe(false);
    expect(isLicenseId(undefined)).toBe(false);
    expect(licenseById('cc0-1.0')?.exe).toBe('creative commons: cc0 1.0');
    expect(licenseById('nope')).toBeUndefined();
  });
});

describe('licence in the .tonga project', () => {
  it('survives a save and reopen', () => {
    const p = { ...newProject(100, 100), license: 'cc-by-nc-4.0' as const };
    expect(parseProject(serializeProject(p)).license).toBe('cc-by-nc-4.0');
  });

  it('is optional, and an unknown id (from a newer Tonga) is dropped without refusing the drawing', () => {
    expect(parseProject(serializeProject(newProject(10, 10)))).not.toHaveProperty('license');
    const doc = { ...newProject(10, 10), license: 'cc-by-9.0' };
    expect(parseProject(JSON.stringify(doc))).not.toHaveProperty('license');
  });
});

describe('licence in the eXeLearning package', () => {
  const slide = { width: 400, height: 200, background: '#ffffff', scene: { objects: [] }, svg: '<svg width="400" height="200"></svg>' };

  it('writes pp_license with eXeLearning\'s own value', () => {
    const doc = contentXml(slide, 'Portada', new Date(), 'cc-by-sa-4.0');
    expect(doc).toContain('<odeProperty><key>pp_license</key><value>creative commons: attribution - share alike 4.0</value></odeProperty>');
  });

  it('writes nothing when the drawing has no licence', () => {
    expect(contentXml(slide, 'Portada')).not.toContain('pp_license');
  });
});

describe('licence badge on the canvas', () => {
  let editor: Editor;

  beforeEach(async () => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    // The CC0 badge is drawn wider here, to check that a swap keeps the right edge in place.
    editor = new Editor(document.getElementById('c') as HTMLCanvasElement, async (s) => (s.endsWith('cc-zero.svg') ? badgeDataUrl(180) : s.startsWith('repositorios/') ? badgeDataUrl() : s));
    await editor.open(newProject(1000, 500));
  });

  const badges = () => editor.canvas.getObjects().filter((o) => o.licenseBadge !== undefined);

  it('adds the badge in the bottom right corner, selected, as one undo step that also sets the licence', async () => {
    await editor.addLicenseBadge('cc-by-nc-sa-4.0');
    const [badge] = badges();
    expect(badge).toBe(editor.canvas.getActiveObject());
    const box = badge?.getBoundingRect();
    expect(box && box.left + box.width).toBeCloseTo(1000 - 15, 0); // 3 % margin of the short side
    expect(box && box.top + box.height).toBeCloseTo(500 - 15, 0);
    expect(box?.width).toBeCloseTo(110, 0); // 22 % of the short side
    const project = editor.toProject();
    expect(project.license).toBe('cc-by-nc-sa-4.0');
    expect(project.layers.at(-1)?.object.src).toBe('repositorios/licencias/by-nc-sa.svg'); // stored by path, like the library
    expect(project.layers.at(-1)?.object.licenseBadge).toBe('cc-by-nc-sa-4.0'); // marked by its own property
    expect(project.layers.at(-1)?.name).toBe(BADGE_NAME);
    await editor.undo();
    expect(badges()).toHaveLength(0);
    expect(editor.toProject()).not.toHaveProperty('license');
  });

  it('never goes below the 88 px web button on a small canvas', async () => {
    await editor.open(newProject(200, 150));
    await editor.addLicenseBadge('cc-by-4.0');
    expect(badges()[0]?.getScaledWidth()).toBeCloseTo(88, 0);
  });

  it('swaps an existing badge in its place and at its height, keeping its right edge', async () => {
    await editor.addLicenseBadge('cc-by-4.0');
    const old = badges()[0];
    old?.set({ left: 300, top: 100, scaleX: 2, scaleY: 2 }).setCoords();
    const right = (old?.left ?? 0) + (old?.getScaledWidth() ?? 0) / 2;
    editor.addShape('rect'); // the badge is no longer the top layer
    editor.order('front');
    await editor.addLicenseBadge('cc0-1.0');
    const [badge] = badges();
    expect(badges()).toHaveLength(1);
    expect(badge?.getScaledHeight()).toBeCloseTo(84, 5);
    expect((badge?.left ?? 0) + (badge?.getScaledWidth() ?? 0) / 2).toBeCloseTo(right, 5);
    expect(badge?.top).toBe(100);
    expect(editor.layers().map((l) => l.name)).toEqual(expect.arrayContaining([BADGE_NAME]));
    expect(editor.toProject().license).toBe('cc0-1.0');
    expect(editor.currentLicense).toBe('cc0-1.0');
  });

  it('keeps the licence when the project is reopened', async () => {
    await editor.addLicenseBadge('cc-by-nd-4.0');
    const saved = serializeProject(editor.toProject());
    await editor.open(newProject(10, 10));
    expect(editor.currentLicense).toBeUndefined();
    await editor.open(parseProject(saved));
    expect(editor.currentLicense).toBe('cc-by-nd-4.0');
  });

  it('recognises the badge by its property, not its name: a renamed badge is still swapped, never duplicated', async () => {
    await editor.addLicenseBadge('cc-by-4.0');
    const id = badges()[0]?.id ?? '';
    editor.rename(id, 'Mi sello');
    await editor.addLicenseBadge('cc-by-sa-4.0');
    expect(badges()).toHaveLength(1);
    expect(editor.layers().map((l) => l.name)).toEqual(['Mi sello']); // the person's name is kept
    expect(editor.currentLicense).toBe('cc-by-sa-4.0');
  });

  it('has no licence once the badge is deleted, and gets it back on undo', async () => {
    await editor.addLicenseBadge('cc-by-sa-4.0');
    editor.removeSelected();
    expect(editor.currentLicense).toBeUndefined();
    expect(editor.toProject()).not.toHaveProperty('license');
    await editor.undo();
    expect(editor.currentLicense).toBe('cc-by-sa-4.0');
  });

  it('takes the licence from the badge, not from a stale field in the file', async () => {
    await editor.open(parseProject(JSON.stringify({ ...newProject(100, 100), license: 'cc-by-4.0' })));
    expect(editor.currentLicense).toBeUndefined();
    expect(editor.toProject()).not.toHaveProperty('license');
  });

  it('ignores an unknown licence', async () => {
    await editor.addLicenseBadge('nope' as never);
    expect(badges()).toHaveLength(0);
  });
});
