// Frozen programmatic API exposed on window.tonga (and window.applyOkfProjectConfig) for AI web agents.
import { searchAssets, type Catalog, type CatalogAsset } from '../assets/catalog';
import type { LayerInfo, SelectionInfo } from '../canvas/editor';
import { CLASSROOM_FONTS, SYSTEM_FONTS } from '../canvas/fonts';
import { CANVAS_PRESETS, MAX_RECIPE_ITEMS, RECIPE_FORMAT, RECIPE_VERSION } from '../canvas/recipe';
import { SHAPES, type ShapeKind } from '../canvas/shapes';
import { DIAGRAMS, TEMPLATES, type DiagramKind, type TemplateKind } from '../canvas/templates';
import { UserError } from '../errors';
import {
  HEX_COLOR, MAX_CANVAS_SIDE, isSafeImageSrc, migrate, parseProject,
  type Background, type Project,
} from '../project/schema';

export const OKF_VERSION = '1.3.0';
export const EXPORT_FORMATS = ['png', 'jpeg', 'svg', 'pdf', 'elpx', 'tonga'] as const;
export type ApiExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ApplyRecipeOptions {
  mode?: 'replace' | 'append';
}

export interface ExportBlobOptions {
  scale?: number;
  quality?: number;
  transparent?: boolean;
}

export interface CatalogSummary {
  categories: Catalog['categories'];
  collections: Catalog['collections'];
  totalAssets: number;
}

export interface CanvasInfo {
  width: number;
  height: number;
  background: Background;
  title: string;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
}

export interface TongaCapabilities {
  version: string;
  okfVersion: string;
  recipeFormat: string;
  recipeVersion: number;
  maxCanvasSide: number;
  maxRecipeItems: number;
  canvasPresets: typeof CANVAS_PRESETS;
  templates: { kind: TemplateKind; label: string }[];
  diagrams: { kind: DiagramKind; label: string }[];
  shapes: { kind: ShapeKind; label: string; group: string; open: boolean }[];
  fonts: { system: string[]; classroom: { family: string; weights: number[] }[] };
  exportFormats: readonly ApiExportFormat[];
}

export interface TongaHost {
  readonly version: string;
  getProject(): Project;
  getLayers(): LayerInfo[];
  getSelection(): SelectionInfo | null;
  getCanvasInfo(): CanvasInfo;
  loadCatalog(): Promise<Catalog>;
  applyRecipe(input: unknown, opts: Required<ApplyRecipeOptions>): Promise<void>;
  openProject(project: Project): Promise<void>;
  addText(text?: string): Promise<string | null>;
  addShape(kind: ShapeKind): Promise<string | null>;
  addImage(canonical: string, name?: string): Promise<string | null>;
  addQr(text: string): Promise<string | null>;
  addDiagram(kind: DiagramKind): Promise<string[]>;
  connect(fromId: string, toId: string, arrow: boolean): Promise<boolean>;
  select(ids: string[]): Promise<void>;
  updateSelection(props: Record<string, unknown>): Promise<void>;
  renameLayer(id: string, name: string): Promise<void>;
  setVisible(id: string, visible: boolean): Promise<void>;
  setLocked(id: string, locked: boolean): Promise<void>;
  removeSelected(): Promise<void>;
  setBackground(bg: Background): Promise<void>;
  resizeCanvas(width: number, height: number): Promise<void>;
  undo(): Promise<void>;
  redo(): Promise<void>;
  renderPreviewDataUrl(maxSide: number): string;
  exportBlob(format: ApiExportFormat, opts: Required<ExportBlobOptions>): Promise<Blob>;
}

const EDITABLE_PROPS = new Set([
  'left', 'top', 'angle', 'opacity', 'fill', 'stroke', 'strokeWidth',
  'text', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'underline', 'textAlign',
]);
const NUMERIC_PROPS = new Set(['left', 'top', 'angle', 'opacity', 'strokeWidth', 'fontSize']);
const TEXT_ALIGNS = new Set(['left', 'center', 'right']);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function validateBackground(bg: unknown): Background {
  if (!isRecord(bg)) throw new UserError('El fondo no es válido.');
  if (bg.kind === 'transparent') return { kind: 'transparent' };
  if (bg.kind === 'color' && typeof bg.color === 'string' && HEX_COLOR.test(bg.color)) return { kind: 'color', color: bg.color };
  if (bg.kind === 'image' && typeof bg.src === 'string' && isSafeImageSrc(bg.src)) return { kind: 'image', src: bg.src };
  throw new UserError('El fondo no es válido.');
}

function sanitizeSelectionProps(props: unknown): Record<string, unknown> {
  if (!isRecord(props)) throw new UserError('Las propiedades deben ser un objeto.');
  const entries = Object.entries(props);
  if (!entries.length) throw new UserError('Indica al menos una propiedad para modificar.');
  const clean: Record<string, unknown> = {};
  for (const [key, val] of entries) {
    if (!EDITABLE_PROPS.has(key)) throw new UserError(`La propiedad «${key}» no se puede modificar desde la API.`);
    if (NUMERIC_PROPS.has(key)) {
      if (typeof val !== 'number' || !Number.isFinite(val)) throw new UserError(`El valor de «${key}» debe ser un número válido.`);
      if (key === 'opacity' && (val < 0 || val > 1)) throw new UserError('La opacidad debe estar entre 0 y 1.');
      if (key === 'strokeWidth' && (val < 0 || val > 200)) throw new UserError('El grosor del trazo debe estar entre 0 y 200.');
      if (key === 'fontSize' && (val < 6 || val > 500)) throw new UserError('El tamaño de letra debe estar entre 6 y 500.');
      clean[key] = val;
    } else if (key === 'fill' || key === 'stroke') {
      if (val !== null && (typeof val !== 'string' || !HEX_COLOR.test(val))) {
        throw new UserError(`El color de «${key}» debe tener formato #rrggbb o ser null.`);
      }
      clean[key] = val;
    } else if (key === 'underline') {
      if (typeof val !== 'boolean') throw new UserError('El subrayado debe ser booleano.');
      clean[key] = val;
    } else if (key === 'textAlign') {
      if (typeof val !== 'string' || !TEXT_ALIGNS.has(val)) throw new UserError('La alineación de texto no es válida.');
      clean[key] = val;
    } else {
      if (typeof val !== 'string') throw new UserError(`El valor de «${key}» debe ser texto.`);
      clean[key] = val.slice(0, 10_000);
    }
  }
  return clean;
}

export function createTongaApi(host: TongaHost) {
  const api = {
    version: host.version,
    okfVersion: OKF_VERSION,

    getCapabilities(): TongaCapabilities {
      return {
        version: host.version,
        okfVersion: OKF_VERSION,
        recipeFormat: RECIPE_FORMAT,
        recipeVersion: RECIPE_VERSION,
        maxCanvasSide: MAX_CANVAS_SIDE,
        maxRecipeItems: MAX_RECIPE_ITEMS,
        canvasPresets: CANVAS_PRESETS,
        templates: TEMPLATES.map(({ kind, label }) => ({ kind, label })),
        diagrams: DIAGRAMS.map(({ kind, label }) => ({ kind, label })),
        shapes: SHAPES.map((s) => ({ kind: s.kind, label: s.label, group: s.group, open: 'open' in s && s.open === true })),
        fonts: {
          system: [...SYSTEM_FONTS],
          classroom: CLASSROOM_FONTS.map(({ family, weights }) => ({ family, weights: [...weights] })),
        },
        exportFormats: EXPORT_FORMATS,
      };
    },

    getProject: (): Project => host.getProject(),
    getLayers: (): LayerInfo[] => host.getLayers(),
    getSelection: (): SelectionInfo | null => host.getSelection(),
    getCanvasInfo: (): CanvasInfo => host.getCanvasInfo(),

    async getCatalogSummary(): Promise<CatalogSummary> {
      const catalog = await host.loadCatalog();
      return { categories: catalog.categories, collections: catalog.collections, totalAssets: catalog.assets.length };
    },

    async searchLibrary(query: string, collection = '', limit = 50): Promise<CatalogAsset[]> {
      if (typeof query !== 'string' || typeof collection !== 'string') {
        throw new UserError('Los parámetros de búsqueda deben ser texto.');
      }
      const n = typeof limit === 'number' && Number.isFinite(limit) ? clamp(Math.round(limit), 1, 200) : 50;
      const catalog = await host.loadCatalog();
      return searchAssets(catalog, query, collection).slice(0, n);
    },

    async applyRecipe(input: unknown, opts: ApplyRecipeOptions = {}): Promise<void> {
      const mode = opts.mode ?? 'replace';
      if (mode !== 'replace' && mode !== 'append') throw new UserError('El modo debe ser «replace» o «append».');
      await host.applyRecipe(input, { mode });
    },

    async openProject(input: unknown): Promise<void> {
      const project = typeof input === 'string' ? parseProject(input) : migrate(input);
      await host.openProject(project);
    },

    addText: (text?: string): Promise<string | null> => host.addText(text),

    addShape(kind: ShapeKind): Promise<string | null> {
      if (!SHAPES.some((s) => s.kind === kind)) throw new UserError(`La forma «${String(kind)}» no existe.`);
      return host.addShape(kind);
    },

    async addLibraryImage(srcOrId: string, name?: string): Promise<string | null> {
      if (typeof srcOrId !== 'string' || !srcOrId.trim()) throw new UserError('Indica una ruta o identificador de imagen.');
      const ref = srcOrId.trim();
      if (isSafeImageSrc(ref)) return host.addImage(ref, name);
      const catalog = await host.loadCatalog();
      const asset = catalog.assets.find((a) => a.id === ref);
      if (!asset) throw new UserError('La imagen indicada no pertenece a la biblioteca ni es un origen permitido.');
      return host.addImage(asset.file, name ?? asset.title);
    },

    addQr: (text: string): Promise<string | null> => host.addQr(text),

    addDiagram(kind: DiagramKind): Promise<string[]> {
      if (!DIAGRAMS.some((d) => d.kind === kind)) throw new UserError(`El diagrama «${String(kind)}» no existe.`);
      return host.addDiagram(kind);
    },

    connect(fromId: string, toId: string, arrow = true): Promise<boolean> {
      if (!fromId || !toId || fromId === toId) throw new UserError('Indica dos capas distintas para conectar.');
      return host.connect(fromId, toId, arrow);
    },

    select(ids: string[]): Promise<void> {
      if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new UserError('La selección debe ser una lista de ids.');
      return host.select(ids);
    },

    updateSelection: (props: Record<string, unknown>): Promise<void> => host.updateSelection(sanitizeSelectionProps(props)),
    renameLayer: (id: string, name: string): Promise<void> => host.renameLayer(id, name),
    setVisible: (id: string, visible: boolean): Promise<void> => host.setVisible(id, visible),
    setLocked: (id: string, locked: boolean): Promise<void> => host.setLocked(id, locked),
    removeSelected: (): Promise<void> => host.removeSelected(),

    setBackground: (bg: Background): Promise<void> => host.setBackground(validateBackground(bg)),

    resizeCanvas(width: number, height: number): Promise<void> {
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE) {
        throw new UserError(`El tamaño del lienzo debe estar entre 1 y ${MAX_CANVAS_SIDE} px.`);
      }
      return host.resizeCanvas(width, height);
    },

    undo: (): Promise<void> => host.undo(),
    redo: (): Promise<void> => host.redo(),

    renderPreviewDataUrl(opts: { maxSide?: number } = {}): string {
      const maxSide = typeof opts.maxSide === 'number' && Number.isFinite(opts.maxSide) ? clamp(Math.round(opts.maxSide), 64, 2048) : 800;
      return host.renderPreviewDataUrl(maxSide);
    },

    exportBlob(format: ApiExportFormat, opts: ExportBlobOptions = {}): Promise<Blob> {
      if (!EXPORT_FORMATS.includes(format)) throw new UserError(`Formato de exportación no admitido: «${String(format)}».`);
      const scale = typeof opts.scale === 'number' && Number.isFinite(opts.scale) ? clamp(opts.scale, 0.5, 4) : 1;
      const quality = typeof opts.quality === 'number' && Number.isFinite(opts.quality) ? clamp(opts.quality, 0.1, 1) : 0.92;
      return host.exportBlob(format, { scale, quality, transparent: opts.transparent === true });
    },
  };
  return Object.freeze(api);
}

export type TongaApi = ReturnType<typeof createTongaApi>;

declare global {
  interface Window {
    tonga?: TongaApi;
    applyOkfProjectConfig?: (input: unknown, opts?: ApplyRecipeOptions) => Promise<void>;
  }
}

export function installTongaApi(api: TongaApi, target: Window = window): void {
  target.tonga = api;
  target.applyOkfProjectConfig = (input: unknown, opts?: ApplyRecipeOptions) => api.applyRecipe(input, opts);
}
