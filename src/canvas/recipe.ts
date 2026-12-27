// Compiles compact declarative AI recipes ("tonga-recipe") into validated .tonga v1 projects.
import {
  FabricImage, Shadow, StaticCanvas, loadSVGFromString, util,
  type FabricObject, type FabricObjectProps,
} from 'fabric';
import { UserError } from '../errors';
import { checkImageSize, sanitizeSvg } from '../import/svg';
import {
  CURRENT_VERSION, FORMAT, HEX_COLOR, MAX_CANVAS_SIDE, isRecord, isSafeImageSrc, migrate,
  newProject, parseProject, serializeProject, validateBackground,
  type Background, type Project,
} from '../project/schema';
import { readProject, type SourceResolver } from './document';
import { makeConnector } from './links';
import { makeQr, QR_CORNER_SHAPES, QR_ECC_LEVELS, QR_MODULE_SHAPES, type QrCornerShape, type QrEcc, type QrModuleShape } from './qr';
import { SHAPES, type ShapeDef, type ShapeKind } from './shapes';
import {
  DEFAULT_STROKE, dashFor, defaultShapeDimensions, makeGradient, makeShape, makeText,
  type GradientFill, type LineStyle, type ShadowStyle,
} from './styles';
import { DIAGRAMS, TEMPLATES, buildDiagram, buildTemplate, type DiagramKind, type TemplateKind } from './templates';

export const RECIPE_FORMAT = 'tonga-recipe';
export const RECIPE_VERSION = 1;
export const MAX_RECIPE_ITEMS = 200;

export const CANVAS_PRESETS = {
  'a4-landscape': { width: 1123, height: 794 },
  'a4-portrait': { width: 794, height: 1123 },
  '16:9': { width: 1920, height: 1080 },
  square: { width: 1080, height: 1080 },
} as const;

export type CanvasPreset = keyof typeof CANVAS_PRESETS;

export class RecipeError extends UserError {}

export interface RecipeCanvas {
  preset?: CanvasPreset;
  width?: number;
  height?: number;
  background?: Background;
}

export interface RecipeBaseItem {
  id?: string;
  name?: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  angle?: number;
  shadow?: Partial<ShadowStyle> | null;
}

export interface RecipeTextItem extends RecipeBaseItem {
  kind: 'text';
  text: string;
  x?: number;
  y?: number;
  width?: number;
  fontSize?: number;
  fontFamily?: string;
  fill?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textAlign?: 'left' | 'center' | 'right';
}

export interface RecipeShapeItem extends RecipeBaseItem {
  kind: 'shape';
  shape: ShapeKind;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string | GradientFill | null;
  stroke?: string | null;
  strokeWidth?: number;
  lineStyle?: LineStyle;
  text?: string;
  textColor?: string;
  fontFamily?: string;
  fontSize?: number;
}

export interface RecipeImageItem extends RecipeBaseItem {
  kind: 'image';
  src: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface RecipeQrItem extends RecipeBaseItem {
  kind: 'qr';
  text: string;
  x?: number;
  y?: number;
  size?: number;
  color?: string;
  background?: string;
  modules?: QrModuleShape;
  corners?: QrCornerShape;
  /** Error-correction level (L, M, Q or H); defaults to M. A centre image still forces H. */
  ecc?: QrEcc;
  /** A canonical image source centred on the code; raises the error correction to level H. */
  image?: string;
}

export interface RecipeDiagramItem {
  kind: 'diagram';
  diagram: DiagramKind;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
}

export interface RecipeConnectorItem {
  id?: string;
  kind: 'connector';
  name?: string;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  from: string;
  to: string;
  arrow?: boolean;
  stroke?: string;
  strokeWidth?: number;
  lineStyle?: LineStyle;
}

export interface RecipeSvgItem extends RecipeBaseItem {
  kind: 'svg';
  svg: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export type RecipeItem =
  | RecipeTextItem
  | RecipeShapeItem
  | RecipeImageItem
  | RecipeQrItem
  | RecipeDiagramItem
  | RecipeConnectorItem
  | RecipeSvgItem;

export interface TongaRecipe {
  format: typeof RECIPE_FORMAT;
  version: typeof RECIPE_VERSION;
  title?: string;
  canvas?: RecipeCanvas;
  template?: TemplateKind;
  items?: RecipeItem[];
}

export interface BuildRecipeOptions {
  /** Fallback size when `canvas` does not declare preset/width/height (used in append mode). */
  defaultSize?: { width: number; height: number };
  /** Whether top-level `template` is allowed (false in append mode). */
  allowTemplate?: boolean;
}

const ID_RE = /^[\w-]{1,64}$/;
const TEXT_ALIGNS = new Set(['left', 'center', 'right']);
const LINE_STYLES = new Set<LineStyle>(['solid', 'dashed', 'dotted']);
const GRADIENT_DIRS = new Set(['horizontal', 'vertical', 'diagonal']);

const TOP_KEYS = new Set(['format', 'version', 'title', 'canvas', 'template', 'items']);
const CANVAS_KEYS = new Set(['preset', 'width', 'height', 'background']);
const SHADOW_KEYS = new Set(['color', 'blur', 'offsetX', 'offsetY']);
const GRADIENT_KEYS = new Set(['from', 'to', 'direction']);
const BASE_KEYS = ['id', 'kind', 'name', 'visible', 'locked', 'opacity', 'angle', 'shadow'] as const;

const ITEM_KEYS: Record<RecipeItem['kind'], ReadonlySet<string>> = {
  text: new Set([...BASE_KEYS, 'text', 'x', 'y', 'width', 'fontSize', 'fontFamily', 'fill', 'bold', 'italic', 'underline', 'textAlign']),
  shape: new Set([...BASE_KEYS, 'shape', 'x', 'y', 'width', 'height', 'fill', 'stroke', 'strokeWidth', 'lineStyle', 'text', 'textColor', 'fontFamily', 'fontSize']),
  image: new Set([...BASE_KEYS, 'src', 'x', 'y', 'width', 'height']),
  qr: new Set([...BASE_KEYS, 'text', 'x', 'y', 'size', 'color', 'background', 'modules', 'corners', 'ecc', 'image']),
  diagram: new Set(['kind', 'diagram', 'x', 'y', 'width', 'height', 'visible', 'locked', 'opacity']),
  connector: new Set(['id', 'kind', 'name', 'visible', 'locked', 'opacity', 'from', 'to', 'arrow', 'stroke', 'strokeWidth', 'lineStyle']),
  svg: new Set([...BASE_KEYS, 'svg', 'x', 'y', 'width', 'height']),
};

const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function checkAllowedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>, where: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) throw new RecipeError(`Propiedad desconocida «${key}» en ${where}.`);
  }
}

function optNum(v: unknown, fallback: number, label: string, min = -1e5, max = 1e5): number {
  if (v === undefined) return fallback;
  if (!isFiniteNum(v) || v < min || v > max) throw new RecipeError(`El valor de «${label}» no es válido.`);
  return v;
}

function optBool(v: unknown, fallback: boolean, label: string): boolean {
  if (v === undefined) return fallback;
  if (typeof v !== 'boolean') throw new RecipeError(`El valor de «${label}» debe ser booleano.`);
  return v;
}

function optText(v: unknown, fallback: string, label: string, maxLen = 200): string {
  if (v === undefined) return fallback;
  if (typeof v !== 'string') throw new RecipeError(`El valor de «${label}» debe ser texto.`);
  return v.slice(0, maxLen);
}

function parseFontFamily(v: unknown): string {
  if (v === undefined) return 'Arial';
  if (typeof v !== 'string' || !v.trim()) throw new RecipeError('El nombre de la tipografía no es válido.');
  return v.trim().slice(0, 80);
}

function parseLineStyle(v: unknown): LineStyle {
  if (v === undefined) return 'solid';
  if (typeof v !== 'string' || !LINE_STYLES.has(v as LineStyle)) {
    throw new RecipeError('El estilo de línea debe ser solid, dashed o dotted.');
  }
  return v as LineStyle;
}

const MODULE_SHAPES = new Set<QrModuleShape>(QR_MODULE_SHAPES);
const CORNER_SHAPES = new Set<QrCornerShape>(QR_CORNER_SHAPES);
const ECC_LEVELS = new Set<QrEcc>(QR_ECC_LEVELS);
function parseModuleShape(v: unknown): QrModuleShape {
  if (v === undefined) return 'square';
  if (typeof v !== 'string' || !MODULE_SHAPES.has(v as QrModuleShape)) {
    throw new RecipeError('La forma de los módulos debe ser square, rounded o dots.');
  }
  return v as QrModuleShape;
}
function parseCornerShape(v: unknown): QrCornerShape {
  if (v === undefined) return 'square';
  if (typeof v !== 'string' || !CORNER_SHAPES.has(v as QrCornerShape)) {
    throw new RecipeError('La forma de las esquinas debe ser square, rounded o circular.');
  }
  return v as QrCornerShape;
}
function parseEcc(v: unknown): QrEcc {
  if (v === undefined) return 'M';
  if (typeof v !== 'string' || !ECC_LEVELS.has(v as QrEcc)) {
    throw new RecipeError('La corrección de errores debe ser L, M, Q o H.');
  }
  return v as QrEcc;
}

function parseTextAlign(v: unknown): 'left' | 'center' | 'right' {
  if (v === undefined) return 'center';
  if (typeof v !== 'string' || !TEXT_ALIGNS.has(v)) {
    throw new RecipeError('La alineación de texto debe ser left, center o right.');
  }
  return v as 'left' | 'center' | 'right';
}

function parseColor(v: unknown, fallback: string, label: string): string {
  if (v === undefined) return fallback;
  if (typeof v !== 'string' || !HEX_COLOR.test(v)) throw new RecipeError(`El color de «${label}» debe tener formato #rrggbb.`);
  return v;
}

function parseFill(v: unknown, fallback?: string | null): string | ReturnType<typeof makeGradient> | null | undefined {
  if (v === undefined) return fallback;
  if (v === null || v === 'transparent') return null;
  if (typeof v === 'string') return parseColor(v, '', 'relleno');
  if (isRecord(v) && typeof v.from === 'string' && typeof v.to === 'string' && typeof v.direction === 'string') {
    checkAllowedKeys(v, GRADIENT_KEYS, 'el degradado');
    if (!HEX_COLOR.test(v.from) || !HEX_COLOR.test(v.to) || !GRADIENT_DIRS.has(v.direction)) {
      throw new RecipeError('El degradado de relleno no es válido.');
    }
    return makeGradient({ from: v.from, to: v.to, direction: v.direction as GradientFill['direction'] });
  }
  throw new RecipeError('El relleno indicado no es válido.');
}

function parseShadow(v: unknown): Shadow | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (!isRecord(v)) throw new RecipeError('La sombra indicada no es válida.');
  checkAllowedKeys(v, SHADOW_KEYS, 'la sombra');
  return new Shadow({
    color: parseColor(v.color, '#1f2937', 'sombra'),
    blur: optNum(v.blur, 12, 'desenfoque de sombra', 0, 100),
    offsetX: optNum(v.offsetX, 4, 'desplazamiento X de sombra', -200, 200),
    offsetY: optNum(v.offsetY, 6, 'desplazamiento Y de sombra', -200, 200),
  });
}

function parseCanvas(
  raw: unknown,
  defaultSize: { width: number; height: number } = CANVAS_PRESETS['a4-landscape'],
): { width: number; height: number; background: Background } {
  if (raw === undefined) return { ...defaultSize, background: { kind: 'transparent' } };
  if (!isRecord(raw)) throw new RecipeError('La configuración del lienzo no es válida.');
  checkAllowedKeys(raw, CANVAS_KEYS, 'canvas');
  let base: { readonly width: number; readonly height: number } = defaultSize;
  if (raw.preset !== undefined) {
    if (typeof raw.preset !== 'string' || !Object.hasOwn(CANVAS_PRESETS, raw.preset)) {
      throw new RecipeError('El formato predefinido de lienzo no es válido.');
    }
    base = CANVAS_PRESETS[raw.preset as CanvasPreset];
  }
  const side = (v: unknown, def: number): number => {
    if (v === undefined) return def;
    if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > MAX_CANVAS_SIDE) {
      throw new RecipeError(`El tamaño del lienzo debe estar entre 1 y ${MAX_CANVAS_SIDE} px.`);
    }
    return v as number;
  };
  return { width: side(raw.width, base.width), height: side(raw.height, base.height), background: validateBackground(raw.background) };
}

function applyItemScale(
  obj: FabricObject,
  natW: number,
  natH: number,
  reqW: unknown,
  reqH: unknown,
  canvasW: number,
  canvasH: number,
): void {
  const iw = natW || 1;
  const ih = natH || 1;
  if (reqW !== undefined || reqH !== undefined) {
    const w = reqW !== undefined ? optNum(reqW, iw, 'width', 1, MAX_CANVAS_SIDE) : undefined;
    const h = reqH !== undefined ? optNum(reqH, ih, 'height', 1, MAX_CANVAS_SIDE) : undefined;
    const targetW = w ?? ((h ?? ih) * iw) / ih;
    const targetH = h ?? ((w ?? iw) * ih) / iw;
    obj.set({ scaleX: targetW / iw, scaleY: targetH / ih });
  } else {
    obj.scale(Math.min(1, (canvasW * 0.8) / iw, (canvasH * 0.8) / ih));
  }
}

export function isRecipe(input: unknown): boolean {
  return isRecord(input) && input.format === RECIPE_FORMAT;
}

/**
 * Validates and compiles a compact `tonga-recipe` (or `.tonga` v1 project) into a standard Project.
 * Throws RecipeError / ProjectError / UserError on invalid or unsafe input.
 */
export async function buildRecipe(
  input: unknown,
  resolve: SourceResolver,
  opts: BuildRecipeOptions = {},
): Promise<Project> {
  let doc: unknown = input;
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc);
    } catch {
      throw new RecipeError('La receta no es un JSON válido.');
    }
  }
  if (!isRecord(doc)) throw new RecipeError('La receta debe ser un objeto JSON.');
  if (doc.format === FORMAT) return migrate(doc);
  if (doc.format !== RECIPE_FORMAT) throw new RecipeError('El objeto no corresponde a una receta ni a un proyecto de Tonga.');
  checkAllowedKeys(doc, TOP_KEYS, 'la receta');
  if (!Number.isInteger(doc.version) || (doc.version as number) < 1) throw new RecipeError('La versión de la receta no es válida.');
  if ((doc.version as number) > RECIPE_VERSION) {
    throw new RecipeError('Esta receta requiere una versión más nueva de Tonga.');
  }

  const title = optText(doc.title, '', 'title', 200);
  const { width, height, background } = parseCanvas(doc.canvas, opts.defaultSize);

  let baseProject = newProject(width, height, background);
  baseProject.title = title;
  if (doc.template !== undefined) {
    if (opts.allowTemplate === false) {
      throw new RecipeError('No se puede usar una plantilla al añadir elementos al dibujo actual.');
    }
    const tmpl = TEMPLATES.find((t) => t.kind === doc.template);
    if (!tmpl) throw new RecipeError('La plantilla indicada no existe en Tonga.');
    baseProject = buildTemplate(tmpl.kind, width, height, background, title);
  }

  const items = doc.items ?? [];
  if (!Array.isArray(items)) throw new RecipeError('La lista «items» de la receta debe ser un array.');
  if (items.length > MAX_RECIPE_ITEMS) throw new RecipeError(`La receta no puede superar ${MAX_RECIPE_ITEMS} elementos.`);

  const usedIds = new Set<string>(baseProject.layers.map((l) => l.id));
  for (let i = 0; i < items.length; i++) {
    const rawId = isRecord(items[i]) ? (items[i] as Record<string, unknown>).id : undefined;
    if (rawId !== undefined) {
      if (typeof rawId !== 'string' || !ID_RE.test(rawId)) throw new RecipeError(`El elemento ${i + 1} no tiene un id válido.`);
      if (usedIds.has(rawId)) throw new RecipeError(`Hay dos elementos con el mismo id (${rawId}).`);
      usedIds.add(rawId);
    }
  }
  const flags = new Map<string, { visible: boolean; locked: boolean }>();
  const byId = new Map<string, FabricObject>();
  let seq = 0;

  const allocId = (): string => {
    let id = `r${++seq}`;
    while (usedIds.has(id)) id = `r${++seq}`;
    usedIds.add(id);
    return id;
  };

  const canvas = new StaticCanvas(undefined, { width, height, renderOnAddRemove: false });
  try {
    const unit = Math.round(Math.min(width, height) / 4);
    const register = (obj: FabricObject, id: string, raw: Record<string, unknown>, defaultName: string) => {
      const rawName = optText(raw.name, '', 'name', 200).trim();
      const name = rawName || defaultName;
      const opacity = optNum(raw.opacity, 1, 'opacidad', 0, 1);
      const angle = optNum(raw.angle, 0, 'ángulo', -3600, 3600);
      const shadow = parseShadow(raw.shadow);
      obj.set({ id, name, opacity, angle, ...(shadow !== undefined ? { shadow } : {}) });
      obj.setCoords();
      flags.set(id, { visible: optBool(raw.visible, true, 'visible'), locked: optBool(raw.locked, false, 'locked') });
      byId.set(id, obj);
      return obj;
    };

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!isRecord(item) || typeof item.kind !== 'string') throw new RecipeError(`El elemento ${i + 1} no tiene un tipo válido.`);
      if (!Object.hasOwn(ITEM_KEYS, item.kind)) {
        throw new RecipeError(`Tipo de elemento desconocido: «${item.kind}».`);
      }
      const kind = item.kind as RecipeItem['kind'];
      checkAllowedKeys(item, ITEM_KEYS[kind], `el elemento ${i + 1}`);
      const id = typeof item.id === 'string' ? item.id : allocId();
      const x = optNum(item.x, width / 2, 'x');
      const y = optNum(item.y, height / 2, 'y');

      if (kind === 'text') {
        if (typeof item.text !== 'string') throw new RecipeError(`El texto ${i + 1} debe incluir la propiedad «text».`);
        const tb = makeText(item.text.slice(0, 10_000), unit, {
          left: x,
          top: y,
          width: optNum(item.width, unit * 2, 'width', 20, MAX_CANVAS_SIDE),
          fontSize: optNum(item.fontSize, Math.max(16, Math.round(unit / 4)), 'fontSize', 6, 500),
          fontFamily: parseFontFamily(item.fontFamily),
          fill: parseColor(item.fill, DEFAULT_STROKE, 'color de texto'),
          fontWeight: optBool(item.bold, false, 'bold') ? 'bold' : 'normal',
          fontStyle: optBool(item.italic, false, 'italic') ? 'italic' : 'normal',
          underline: optBool(item.underline, false, 'underline'),
          textAlign: parseTextAlign(item.textAlign),
        });
        canvas.add(register(tb, id, item, `Texto ${i + 1}`));
      } else if (kind === 'shape') {
        const def = SHAPES.find((s) => s.kind === item.shape) as (ShapeDef & { kind: ShapeKind }) | undefined;
        if (!def) throw new RecipeError(`La forma «${String(item.shape)}» no existe.`);
        const defaults = defaultShapeDimensions(def.kind, unit);
        const w = optNum(item.width, defaults.width, 'width', 4, MAX_CANVAS_SIDE);
        const h = optNum(item.height, defaults.height, 'height', 4, MAX_CANVAS_SIDE);
        const strokeWidth = optNum(item.strokeWidth, def.kind === 'line' || def.open ? 4 : 2, 'strokeWidth', 0, 200);
        const stroke = item.stroke === null ? null : parseColor(item.stroke, DEFAULT_STROKE, 'trazo');
        const lineStyle = parseLineStyle(item.lineStyle);
        const strokeDashArray = dashFor(lineStyle, strokeWidth) ?? undefined;
        const fill = parseFill(item.fill, def.open || def.kind === 'line' ? null : undefined);
        const look: Partial<FabricObjectProps> = {
          left: x, top: y, stroke, strokeWidth, strokeDashArray,
          // Dots are zero-length dashes: only a round cap draws them (as Editor.setLineStyle does).
          ...(lineStyle === 'dotted' ? { strokeLineCap: 'round' as const } : {}),
          ...(fill !== undefined ? { fill } : {}),
        };
        const { object: shape } = makeShape(def.kind, w, h, look);
        canvas.add(register(shape, id, item, def.label));

        if (item.text !== undefined) {
          if (typeof item.text !== 'string') throw new RecipeError(`El texto interior de la forma ${i + 1} debe ser texto.`);
          if (item.text.length > 0 && !def.open && def.kind !== 'line') {
            const innerId = allocId();
            const tb = makeText(item.text.slice(0, 10_000), unit, {
              left: x,
              top: y,
              width: Math.max(20, shape.getScaledWidth() * 0.8),
              fontSize: optNum(item.fontSize, Math.max(14, Math.round(Math.min(h / 5, unit / 6))), 'fontSize', 6, 500),
              fontFamily: parseFontFamily(item.fontFamily),
              fill: parseColor(item.textColor, DEFAULT_STROKE, 'color de texto'),
              attachedTo: id,
            });
            flags.set(innerId, { visible: optBool(item.visible, true, 'visible'), locked: optBool(item.locked, false, 'locked') });
            tb.set({ id: innerId, name: `Texto de ${shape.name ?? def.label}` });
            tb.setCoords();
            canvas.add(tb);
          }
        }
      } else if (kind === 'image') {
        if (typeof item.src !== 'string' || !isSafeImageSrc(item.src)) {
          throw new RecipeError(`La imagen ${i + 1} tiene un origen no permitido.`);
        }
        const img = await FabricImage.fromURL(await resolve(item.src));
        checkImageSize(img.width, img.height);
        img.set({ assetSrc: item.src, left: x, top: y });
        applyItemScale(img, img.width, img.height, item.width, item.height, width, height);
        canvas.add(register(img, id, item, `Imagen ${i + 1}`));
      } else if (kind === 'qr') {
        if (typeof item.text !== 'string') throw new RecipeError(`El código QR ${i + 1} debe incluir la propiedad «text».`);
        const size = optNum(item.size, unit, 'size', 32, 2048);
        const color = parseColor(item.color, DEFAULT_STROKE, 'color QR');
        const bg = item.background === '' || item.background === 'transparent'
          ? 'transparent'
          : parseColor(item.background, '#ffffff', 'fondo QR');
        let image: string | null = null;
        let centre: FabricImage | undefined;
        if (item.image !== undefined && item.image !== '') {
          if (typeof item.image !== 'string' || !isSafeImageSrc(item.image)) {
            throw new RecipeError(`El código QR ${i + 1} tiene una imagen con un origen no permitido.`);
          }
          centre = await FabricImage.fromURL(await resolve(item.image));
          checkImageSize(centre.width, centre.height);
          centre.set({ assetSrc: item.image });
          image = item.image;
        }
        const qr = makeQr({ text: item.text.trim(), color, background: bg, moduleShape: parseModuleShape(item.modules), cornerShape: parseCornerShape(item.corners), ecc: parseEcc(item.ecc), image }, size, centre);
        qr.set({ left: x, top: y });
        canvas.add(register(qr, id, item, 'Código QR'));
      } else if (kind === 'diagram') {
        const diag = DIAGRAMS.find((d) => d.kind === item.diagram);
        if (!diag) throw new RecipeError(`El diagrama «${String(item.diagram)}» no existe.`);
        const w = optNum(item.width, width * 0.7, 'width', 40, MAX_CANVAS_SIDE);
        const h = optNum(item.height, height * 0.7, 'height', 40, MAX_CANVAS_SIDE);
        const visible = optBool(item.visible, true, 'visible');
        const locked = optBool(item.locked, false, 'locked');
        const opacity = optNum(item.opacity, 1, 'opacidad', 0, 1);
        const objs = buildDiagram(diag.kind, w, h);
        const ox = x - w / 2;
        const oy = y - h / 2;
        for (const o of objs) {
          // A diagram comes with its own look (the sets of a Venn are translucent): the recipe fades it as a whole.
          o.set({ left: o.left + ox, top: o.top + oy, opacity: o.opacity * opacity });
          o.setCoords();
          const objId = o.id && !usedIds.has(o.id) ? o.id : allocId();
          usedIds.add(objId);
          o.set({ id: objId });
          flags.set(objId, { visible, locked });
          byId.set(objId, o);
          canvas.add(o);
        }
      } else if (kind === 'connector') {
        if (typeof item.from !== 'string' || typeof item.to !== 'string') {
          throw new RecipeError(`El conector ${i + 1} debe indicar «from» y «to».`);
        }
        if (item.from === item.to) throw new RecipeError(`El conector ${i + 1} debe unir dos elementos distintos.`);
        const from = byId.get(item.from);
        const to = byId.get(item.to);
        if (!from || !to) throw new RecipeError(`El conector ${i + 1} apunta a un elemento que no existe todavía.`);
        const strokeWidth = optNum(item.strokeWidth, 3, 'strokeWidth', 1, 200);
        const stroke = parseColor(item.stroke, DEFAULT_STROKE, 'trazo del conector');
        const lineStyle = parseLineStyle(item.lineStyle);
        const conn = makeConnector(from, to, optBool(item.arrow, true, 'arrow'), {
          stroke, strokeWidth, strokeDashArray: dashFor(lineStyle, strokeWidth) ?? undefined,
          strokeLineCap: 'round', strokeLineJoin: 'round',
        });
        register(conn, id, item, 'Conector');
        const objects = canvas.getObjects();
        canvas.insertAt(Math.min(objects.indexOf(from), objects.indexOf(to)), conn);
      } else {
        if (typeof item.svg !== 'string') throw new RecipeError(`El SVG ${i + 1} debe incluir la propiedad «svg».`);
        const clean = sanitizeSvg(item.svg);
        const { objects, options } = await loadSVGFromString(clean.svg);
        const parsed = objects.filter(
          (o): o is FabricObject => Boolean(o) && (!(o instanceof FabricImage) || isSafeImageSrc(o.getSrc())),
        );
        if (!parsed.length) throw new RecipeError('El SVG no contiene elementos dibujables.');
        const group = util.groupSVGElements(parsed, options);
        applyItemScale(group, group.width, group.height, item.width, item.height, width, height);
        group.set({ left: x, top: y });
        canvas.add(register(group, id, item, `SVG ${i + 1}`));
      }
    }

    const compiled = readProject(canvas, { width, height }, background, title);
    for (const layer of compiled.layers) {
      const f = flags.get(layer.id);
      if (f) {
        layer.visible = f.visible;
        layer.locked = f.locked;
      }
    }
    const combined: Project = {
      format: FORMAT,
      version: CURRENT_VERSION,
      title,
      canvas: { width, height, background },
      layers: [...baseProject.layers, ...compiled.layers],
    };
    return parseProject(serializeProject(combined));
  } finally {
    void canvas.dispose();
  }
}
