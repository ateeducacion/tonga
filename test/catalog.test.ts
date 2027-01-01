import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalize, searchAssets, type Catalog } from '../src/assets/catalog';
// @ts-expect-error plain ESM build script without types
import { buildCatalog, parseLines } from '../scripts/build-catalog.mjs';

const asset = (id: string, title: string, collection: string) => ({
  id, title, collection, category: 'c', file: `repositorios/${id}`, thumbnail: '', background: false, license: '', creator: '', source: '',
});
const catalog: Catalog = {
  version: 1,
  categories: [],
  collections: [{ id: 'aves', title: 'Aves', category: 'fauna' }, { id: 'mapas', title: 'Mapas', category: 'fondos' }],
  assets: [asset('aves/aguila_real.png', 'Águila real', 'aves'), asset('aves/canario.png', 'Canario', 'aves'), asset('mapas/Mapa-Europa.png', 'Mapa Europa', 'mapas')],
};

describe('library search', () => {
  it('ignores accents, case and separators', () => {
    expect(normalize('  Águila_Real-1 ')).toBe('aguila real 1');
    expect(searchAssets(catalog, 'AGUILA').map((a) => a.id)).toEqual(['aves/aguila_real.png']);
  });

  it('requires every word and can match the collection title', () => {
    expect(searchAssets(catalog, 'mapa europa')).toHaveLength(1);
    expect(searchAssets(catalog, 'aves').map((a) => a.id)).toEqual(['aves/aguila_real.png', 'aves/canario.png']);
    expect(searchAssets(catalog, 'mapa aguila')).toHaveLength(0);
  });

  it('filters by collection', () => {
    expect(searchAssets(catalog, '', 'mapas')).toHaveLength(1);
  });
});

describe('catalogue builder (RULE-105/044/112)', () => {
  it('tolerates BOM, CRLF and blank lines', () => {
    expect(parseLines('\uFEFFa.png|A\r\n\r\nb.png|B|tongaappfondo\r\n')).toEqual([['a.png', 'A'], null, ['b.png', 'B', 'tongaappfondo'], null]);
    expect(parseLines('a.png|A||Una descripción')).toEqual([['a.png', 'A', '', 'Una descripción']]);
  });

  it('builds the real catalogue without errors: sections, collections, background flag and rights', () => {
    const { catalog: real, errors } = buildCatalog();
    expect(errors).toEqual([]);
    expect(real.categories[0]).toMatchObject({ id: 'fauna', title: 'Fauna' });
    expect(real.collections.find((c: { id: string }) => c.id === 'aves')).toMatchObject({ title: 'Aves', category: 'fauna' });
    const bg = real.assets.find((a: { id: string }) => a.id === 'escenarios/Auditorio_fondo.png');
    expect(bg).toMatchObject({ title: 'Auditorio', background: true, license: 'CC-BY-SA-4.0', creator: 'Gobierno de Canarias' });
    expect(new Set(real.assets.map((a: { id: string }) => a.id)).size).toBe(real.assets.length);
  });

  it('reads an optional description from the fourth field, with or without the background flag (#138)', () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'));
    writeFileSync(join(root, 'lista.txt'), 'tongaappcabecera|Fauna\naves|Aves\n');
    mkdirSync(join(root, 'aves', 'thumbnails'), { recursive: true });
    writeFileSync(
      join(root, 'aves', 'lista.txt'),
      'aguila.svg|Águila||Un águila real planea sobre el risco\n' +
        'cielo.svg|Cielo|tongaappfondo|Un cielo azul despejado\n' +
        'canario.svg|Canario\n',
    );
    for (const f of ['aguila.svg', 'cielo.svg', 'canario.svg']) {
      writeFileSync(join(root, 'aves', f), '<svg/>');
      writeFileSync(join(root, 'aves', 'thumbnails', f), '<svg/>');
    }
    const { catalog: real, errors } = buildCatalog(root);
    expect(errors).toEqual([]);
    const get = (id: string) => real.assets.find((a: { id: string }) => a.id === id);
    expect(get('aves/aguila.svg')).toMatchObject({ description: 'Un águila real planea sobre el risco', background: false });
    expect(get('aves/cielo.svg')).toMatchObject({ description: 'Un cielo azul despejado', background: true });
    expect(get('aves/canario.svg').description).toBeUndefined();
    rmSync(root, { recursive: true });
  });

  it('credits each icon to Lucide (ISC) through its collection’s rights.json', () => {
    const { catalog: real } = buildCatalog();
    const icons = real.assets.filter((a: { category: string }) => a.category === 'iconos-y-simbolos');
    expect(icons.length).toBeGreaterThan(100);
    for (const a of icons) expect(a).toMatchObject({ license: 'ISC', creator: 'Lucide Icons and Contributors', file: expect.stringMatching(/\.svg$/) });
    expect(icons.find((a: { id: string }) => a.id === 'iconosescuela/school.svg')).toMatchObject({ title: 'Colegio' });
  });

  it('offers the multisensory classroom pictograms, with and without background (#78)', () => {
    const { catalog: real } = buildCatalog();
    expect(real.categories).toContainEqual(expect.objectContaining({ id: 'aulas-multisensoriales', title: 'Aulas multisensoriales' }));
    expect(real.collections.find((c: { id: string }) => c.id === 'aulamultisensorial')).toMatchObject({ category: 'aulas-multisensoriales' });
    const pictos = real.assets.filter((a: { collection: string }) => a.collection === 'aulamultisensorial');
    expect(pictos).toHaveLength(16);
    for (const a of pictos) expect(a).toMatchObject({ background: false, license: 'CC-BY-SA-4.0', creator: 'Gobierno de Canarias' });
    expect(pictos.find((a: { id: string }) => a.id === 'aulamultisensorial/fibra_optica.png')).toMatchObject({ title: 'Fibra óptica' });
    expect(pictos.find((a: { id: string }) => a.id === 'aulamultisensorial/fibra_optica_sin_fondo.png')).toMatchObject({ title: 'Fibra óptica (sin fondo)' });
  });

  it('offers the official Creative Commons badges in their own «Licencias» section (#103)', () => {
    const { catalog: real } = buildCatalog();
    expect(real.categories).toContainEqual(expect.objectContaining({ id: 'licencias', title: 'Licencias', collections: ['licencias'] }));
    expect(real.collections.find((c: { id: string }) => c.id === 'licencias')).toMatchObject({ title: 'Licencias Creative Commons', category: 'licencias' });
    const badges = real.assets.filter((a: { collection: string }) => a.collection === 'licencias');
    expect(badges.map((a: { title: string }) => a.title)).toEqual([
      'CC BY 4.0 (Reconocimiento)', 'CC BY-SA 4.0 (Reconocimiento-CompartirIgual)', 'CC BY-NC 4.0 (Reconocimiento-NoComercial)',
      'CC BY-NC-SA 4.0 (Reconocimiento-NoComercial-CompartirIgual)', 'CC BY-ND 4.0 (Reconocimiento-SinObraDerivada)',
      'CC BY-NC-ND 4.0 (Reconocimiento-NoComercial-SinObraDerivada)', 'CC0 1.0 (Dominio público)',
    ]);
    // Trademarks, not CC-licensed: credited to Creative Commons, and kept unmodified (the thumbnail is the same file).
    for (const a of badges) {
      expect(a).toMatchObject({ background: false, creator: 'Creative Commons', source: 'https://creativecommons.org/cc-licenses/', license: expect.stringMatching(/^Marca registrada/) });
      const svg = readFileSync(a.file, 'utf8');
      expect(readFileSync(a.thumbnail, 'utf8')).toBe(svg);
      expect(svg).toMatch(/<svg\b[^>]*width="\d+"[^>]*height="\d+"/); // intrinsic size, so the canvas can draw it
      expect(svg).not.toMatch(/<script|\bon\w+=|href="https?:/i);
    }
    // Searchable as a teacher would type it, without accents.
    expect(searchAssets(real as Catalog, 'licencia dominio publico').map((a) => a.id)).toEqual(['licencias/cc-zero.svg']);
  });

  it('fails on a rights.json without licence, author or source, or that is not JSON', () => {
    const root = mkdtempSync(join(tmpdir(), 'catalog-'));
    writeFileSync(join(root, 'lista.txt'), 'tongaappcabecera|Iconos\nbad|Mal\nbroken|Roto\n');
    for (const [dir, rights] of [['bad', '{"license":"MIT"}'], ['broken', '{']] as const) {
      mkdirSync(join(root, dir, 'thumbnails'), { recursive: true });
      writeFileSync(join(root, dir, 'lista.txt'), 'a.svg|A\n');
      writeFileSync(join(root, dir, 'a.svg'), '<svg/>');
      writeFileSync(join(root, dir, 'thumbnails', 'a.svg'), '<svg/>');
      writeFileSync(join(root, dir, 'rights.json'), rights);
    }
    const { errors } = buildCatalog(root);
    expect(errors).toEqual([
      `${root}/bad/rights.json: needs non-empty "license", "creator" and "source"`,
      `${root}/broken/rights.json: not valid JSON`,
    ]);
    rmSync(root, { recursive: true });
  });

  it('gives every image and thumbnail a content revision for cache busting', () => {
    const { catalog: real } = buildCatalog();
    for (const a of real.assets) expect(a).toMatchObject({ revision: expect.stringMatching(/^[0-9a-f]{12}$/), thumbnailRevision: expect.stringMatching(/^[0-9a-f]{12}$/) });
    expect(real.assets[0].revision).not.toBe(real.assets[0].thumbnailRevision);
  });
});

describe('library URLs', () => {
  it('resolves all legacy bat paths before looking up the current revision', async () => {
    const { resolveSource, setRevisions } = await import('../src/assets/sources');
    const { catalog: real } = buildCatalog();
    const bats = (real as Catalog).assets.filter((a) => a.collection === 'murcielagos');
    expect(bats).toHaveLength(13);
    const old = 'repositorios/aves/Murcielago_Rabudo.png';
    await expect(resolveSource(old)).resolves.toBe('./repositorios/murcielagos/Murcielago_Rabudo.png');
    setRevisions(bats);
    for (const bat of bats) {
      const legacy = bat.file.replace('/murcielagos/', '/aves/');
      const url = `./${bat.file}?v=${bat.revision}`;
      await expect(resolveSource(legacy)).resolves.toBe(url);
      await expect(resolveSource(`./${legacy}`)).resolves.toBe(url);
      await expect(resolveSource(bat.file)).resolves.toBe(url);
    }
    await expect(resolveSource('repositorios/aves/Murcielago_other.png')).resolves.toBe('./repositorios/aves/Murcielago_other.png');
  });

  it('redirects burgado paths only once the destination is in the catalogue', async () => {
    const { resolveSource, libraryUrl, setRevisions } = await import('../src/assets/sources');
    const old = 'repositorios/faunaterrestre/burgado.png';
    const file = 'repositorios/faunamarina/burgado.png';
    const thumbnail = 'repositorios/faunamarina/thumbnails/burgado.png';
    await expect(resolveSource(old)).resolves.toBe(`./${old}`);
    setRevisions([{ file, revision: '123456789abc', thumbnail, thumbnailRevision: 'abcdef123456' }]);
    for (const path of [old, `./${old}`, file]) {
      await expect(resolveSource(path)).resolves.toBe(`./${file}?v=123456789abc`);
    }
    expect(libraryUrl('./repositorios/faunaterrestre/thumbnails/burgado.png')).toBe(`./${thumbnail}?v=abcdef123456`);
    expect(libraryUrl('repositorios/faunaterrestre/otro.png')).toBe('./repositorios/faunaterrestre/otro.png');
  });

  it('redirects the common turtle and its thumbnail only when their destinations exist', async () => {
    const { resolveSource, libraryUrl, setRevisions } = await import('../src/assets/sources');
    const old = 'repositorios/faunamarina/tortuga_comun.png';
    const oldThumbnail = 'repositorios/faunamarina/thumbnails/tortuga_comun.png';
    const file = 'repositorios/faunaterrestre/tortuga_comun.png';
    const thumbnail = 'repositorios/faunaterrestre/thumbnails/tortuga_comun.png';
    await expect(resolveSource(old)).resolves.toBe(`./${old}`);
    expect(libraryUrl(oldThumbnail)).toBe(`./${oldThumbnail}`);
    setRevisions([{ file, revision: '321456789abc', thumbnail, thumbnailRevision: 'abcdef654321' }]);
    for (const path of [old, `./${old}`, file]) {
      await expect(resolveSource(path)).resolves.toBe(`./${file}?v=321456789abc`);
    }
    for (const path of [oldThumbnail, `./${oldThumbnail}`, thumbnail]) {
      expect(libraryUrl(path)).toBe(`./${thumbnail}?v=abcdef654321`);
    }
    expect(libraryUrl('repositorios/faunamarina/tortuga_boba.png')).toBe('./repositorios/faunamarina/tortuga_boba.png');
  });

  it('carry the revision when the catalogue knows it, and are plain otherwise', async () => {
    const { resolveSource, setRevisions, libraryUrl } = await import('../src/assets/sources');
    setRevisions([{ file: 'repositorios/aves/Cuervo.png', revision: '80abd5000000', thumbnail: 'repositorios/aves/thumbnails/Cuervo.png' }]);
    await expect(resolveSource('repositorios/aves/Cuervo.png')).resolves.toBe('./repositorios/aves/Cuervo.png?v=80abd5000000');
    await expect(resolveSource('./repositorios/aves/Cuervo.png')).resolves.toBe('./repositorios/aves/Cuervo.png?v=80abd5000000');
    expect(libraryUrl('repositorios/aves/thumbnails/Cuervo.png')).toBe('./repositorios/aves/thumbnails/Cuervo.png');
  });
});
