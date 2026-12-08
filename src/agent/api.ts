// Frozen programmatic API exposed on window.tonga and aligned with WebMCP tool metadata.
import { searchAssets, type Catalog, type CatalogAsset } from '../assets/catalog';
import { CLASSROOM_FONTS, SYSTEM_FONTS } from '../canvas/fonts';
import { CANVAS_PRESETS, MAX_RECIPE_ITEMS, RECIPE_FORMAT, RECIPE_VERSION } from '../canvas/recipe';
import { SHAPES, type ShapeKind } from '../canvas/shapes';
import { DIAGRAMS, TEMPLATES, type DiagramKind, type TemplateKind } from '../canvas/templates';
import { UserError } from '../errors';
import { MAX_CANVAS_SIDE, isRecord, type Project } from '../project/schema';

export const EXPORT_FORMATS = ['png', 'jpeg', 'svg', 'pdf', 'elpx', 'tonga'] as const;
export type ApiExportFormat = (typeof EXPORT_FORMATS)[number];

export interface ApplyRecipeOptions {
  mode?: 'replace' | 'append';
}

export interface ApplyRecipeResult {
  applied: boolean;
  layerIds: string[];
}

export interface ExportBlobOptions {
  scale?: number;
  quality?: number;
  transparent?: boolean;
}

export interface ToolDescriptor {
  name: string;
  description: string;
  annotations: { readOnlyHint: boolean; consequentialHint?: boolean };
}

export interface TongaCapabilities {
  version: string;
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
  tools: ToolDescriptor[];
}

export interface TongaHost {
  readonly version: string;
  getProject(): Project;
  loadCatalog(): Promise<Catalog>;
  applyRecipe(input: unknown, opts: Required<ApplyRecipeOptions>): Promise<ApplyRecipeResult>;
  exportBlob(format: ApiExportFormat, opts: Required<ExportBlobOptions>): Promise<Blob>;
}

const TOOL_DESCRIPTORS: readonly ToolDescriptor[] = [
  {
    name: 'tonga.get_capabilities',
    description: 'Lists available canvas presets, templates, diagrams, shapes, classroom fonts and export formats.',
    annotations: { readOnlyHint: true },
  },
  {
    name: 'tonga.search_library',
    description: 'Searches the local educational image library by keyword and optional collection id.',
    annotations: { readOnlyHint: true },
  },
  {
    name: 'tonga.get_project',
    description: 'Returns a snapshot copy of the current .tonga v1 project.',
    annotations: { readOnlyHint: true },
  },
  {
    name: 'tonga.apply_recipe',
    description: 'Validates and applies a tonga-recipe (or .tonga v1 project) to replace the canvas or append layers.',
    annotations: { readOnlyHint: false, consequentialHint: true },
  },
  {
    name: 'tonga.export_blob',
    description: 'Renders and exports the current drawing as png, jpeg, svg, pdf, elpx or tonga.',
    annotations: { readOnlyHint: true },
  },
];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function createTongaApi(host: TongaHost) {
  const api = {
    version: host.version,

    getCapabilities(): TongaCapabilities {
      return {
        version: host.version,
        recipeFormat: RECIPE_FORMAT,
        recipeVersion: RECIPE_VERSION,
        maxCanvasSide: MAX_CANVAS_SIDE,
        maxRecipeItems: MAX_RECIPE_ITEMS,
        canvasPresets: structuredClone(CANVAS_PRESETS),
        templates: TEMPLATES.map(({ kind, label }) => ({ kind, label })),
        diagrams: DIAGRAMS.map(({ kind, label }) => ({ kind, label })),
        shapes: SHAPES.map((s) => ({ kind: s.kind, label: s.label, group: s.group, open: 'open' in s && s.open === true })),
        fonts: {
          system: [...SYSTEM_FONTS],
          classroom: CLASSROOM_FONTS.map(({ family, weights }) => ({ family, weights: [...weights] })),
        },
        exportFormats: [...EXPORT_FORMATS],
        tools: TOOL_DESCRIPTORS.map((t) => ({ ...t, annotations: { ...t.annotations } })),
      };
    },

    async searchLibrary(query: string, collection = '', limit = 50): Promise<CatalogAsset[]> {
      if (typeof query !== 'string' || typeof collection !== 'string') {
        throw new UserError('Los parámetros de búsqueda deben ser texto.');
      }
      const n = typeof limit === 'number' && Number.isFinite(limit) ? clamp(Math.round(limit), 1, 200) : 50;
      const catalog = await host.loadCatalog();
      return searchAssets(catalog, query, collection).slice(0, n).map((asset) => ({ ...asset }));
    },

    getProject: (): Project => structuredClone(host.getProject()),

    async applyRecipe(input: unknown, opts: ApplyRecipeOptions = {}): Promise<ApplyRecipeResult> {
      if (!isRecord(opts)) throw new UserError('Las opciones de applyRecipe deben ser un objeto.');
      for (const key of Object.keys(opts)) {
        if (key !== 'mode') throw new UserError(`Opción desconocida en applyRecipe: «${key}».`);
      }
      const mode = opts.mode ?? 'replace';
      if (mode !== 'replace' && mode !== 'append') throw new UserError('El modo debe ser «replace» o «append».');
      return host.applyRecipe(input, { mode });
    },

    async exportBlob(format: ApiExportFormat, opts: ExportBlobOptions = {}): Promise<Blob> {
      if (!EXPORT_FORMATS.includes(format)) throw new UserError(`Formato de exportación no admitido: «${String(format)}».`);
      if (!isRecord(opts)) throw new UserError('Las opciones de exportBlob deben ser un objeto.');
      for (const key of Object.keys(opts)) {
        if (key !== 'scale' && key !== 'quality' && key !== 'transparent') {
          throw new UserError(`Opción desconocida en exportBlob: «${key}».`);
        }
      }
      if (opts.transparent !== undefined && typeof opts.transparent !== 'boolean') {
        throw new UserError('La opción «transparent» debe ser booleana.');
      }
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
  }
}

export function installTongaApi(api: TongaApi, target: Window = window): void {
  target.tonga = api;
}
