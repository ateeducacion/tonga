// Compiles compact declarative AI/OKF recipes ("tonga-recipe") into validated .tonga v1 projects.
import {
  Ellipse, FabricImage, Line, Path, Rect, Shadow, StaticCanvas, Textbox, Triangle, loadSVGFromString, util,
  type FabricObject, type FabricObjectProps,
} from 'fabric';
import { UserError } from '../errors';
import { sanitizeSvg } from '../import/svg';
import {
  CURRENT_VERSION, FORMAT, HEX_COLOR, MAX_CANVAS_SIDE, migrate, newProject, parseProject, serializeProject,
  type Background, type Project,
} from '../project/schema';
import { isSafeImageSrc } from '../project/schema';
import { readProject, type SourceResolver } from './document';
import { DEFAULT_FILL, DEFAULT_STROKE, dashFor, makeGradient, type GradientFill, type LineStyle, type ShadowStyle } from './editor';
import { makeConnector } from './links';
import { makeQr } from './qr';
import { SHAPES, type ShapeDef, type ShapeKind } from './shapes';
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
}

export interface RecipeDiagramItem extends RecipeBaseItem {
  kind: 'diagram';
  diagram: DiagramKind;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface RecipeConnectorItem extends RecipeBaseItem {
  kind: 'connector';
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

const ID_RE = /^[\w-]{1,64}$/;
const TEXT_ALIGNS = new Set(['left', 'center', 'right']);
const LINE_STYLES = new Set<LineStyle>(['solid', 'dashed', 'dotted']);
const GRADIENT_DIRS = new Set(['horizontal', 'vertical', 'diagonal']);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function optNum(v: unknown, fallback: number, label: string, min = -1e5, max = 1e5): number {
  if (v === undefined) return fallback;
  if (!isFiniteNum(v) || v < min || v > max) throw new RecipeError(`El valor de «${label}» no es válido.`);
  return v;
}

function parseColor(v: unknown, fallback: string, label: string): string {
  if (v === undefined) return fallback;
  if (typeof v !== 'string' || !HEX_COLOR.test(v)) throw new RecipeError(`El color de «${label}» debe tener formato #rrggbb.`);
  return v;
}

function parseFill(v: unknown, fallback: string | null): string | ReturnType<typeof makeGradient> | null {
  if (v === undefined) return fallback;
  if (v === null || v === 'transparent') return null;
  if (typeof v === 'string') return parseColor(v, '', 'relleno');
  if (isRecord(v) && typeof v.from === 'string' && typeof v.to === 'string' && typeof v.direction === 'string') {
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
  return new Shadow({
    color: parseColor(v.color, '#1f2937', 'sombra'),
    blur: optNum(v.blur, 12, 'desenfoque de sombra', 0, 100),
    offsetX: optNum(v.offsetX, 4, 'desplazamiento X de sombra', -200, 200),
    offsetY: optNum(v.offsetY, 6, 'desplazamiento Y de sombra', -200, 200),
  });
}

function parseBackground(bg: unknown): Background {
  if (bg === undefined) return { kind: 'transparent' };
  if (!isRecord(bg)) throw new RecipeError('El fondo de la receta no es válido.');
  if (bg.kind === 'transparent') return { kind: 'transparent' };
  if (bg.kind === 'color' && typeof bg.color === 'string' && HEX_COLOR.test(bg.color)) return { kind: 'color', color: bg.color };
  if (bg.kind === 'image' && typeof bg.src === 'string' && isSafeImageSrc(bg.src)) return { kind: 'image', src: bg.src };
  throw new RecipeError('El fondo de la receta no es válido.');
}

function parseCanvas(raw: unknown): { width: number; height: number; background: Background } {
  if (raw === undefined) return { ...CANVAS_PRESETS['a4-landscape'], background: { kind: 'transparent' } };
  if (!isRecord(raw)) throw new RecipeError('La configuración del lienzo no es válida.');
  let base: { readonly width: number; readonly height: number } = CANVAS_PRESETS['a4-landscape'];
  if (raw.preset !== undefined) {
    if (typeof raw.preset !== 'string' || !(raw.preset in CANVAS_PRESETS)) {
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
  return { width: side(raw.width, base.width), height: side(raw.height, base.height), background: parseBackground(raw.background) };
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
  const hasW = reqW !== undefined;
  const hasH = reqH !== undefined;
  if (hasW || hasH) {
    const w = hasW ? optNum(reqW, iw, 'width', 1, MAX_CANVAS_SIDE) : undefined;
    const h = hasH ? optNum(reqH, ih, 'height', 1, MAX_CANVAS_SIDE) : undefined;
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
export async function buildRecipe(input: unknown, resolve?: SourceResolver): Promise<Project> {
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
  if (!Number.isInteger(doc.version) || (doc.version as number) < 1) throw new RecipeError('La versión de la receta no es válida.');
  if ((doc.version as number) > RECIPE_VERSION) {
    throw new RecipeError('Esta receta requiere una versión más nueva de Tonga.');
  }

  const title = typeof doc.title === 'string' ? doc.title.slice(0, 200) : '';
  const { width, height, background } = parseCanvas(doc.canvas);

  let baseProject = newProject(width, height, background);
  baseProject.title = title;
  if (doc.template !== undefined) {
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
      const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : defaultName;
      const opacity = optNum(raw.opacity, 1, 'opacidad', 0, 1);
      const angle = optNum(raw.angle, 0, 'ángulo', -3600, 3600);
      const shadow = parseShadow(raw.shadow);
      obj.set({ id, name, opacity, angle, ...(shadow !== undefined ? { shadow } : {}) });
      obj.setCoords();
      flags.set(id, { visible: raw.visible !== false, locked: raw.locked === true });
      byId.set(id, obj);
      return obj;
    };

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!isRecord(item) || typeof item.kind !== 'string') throw new RecipeError(`El elemento ${i + 1} no tiene un tipo válido.`);
      const id = typeof item.id === 'string' ? item.id : allocId();
      const x = optNum(item.x, width / 2, 'x');
      const y = optNum(item.y, height / 2, 'y');

      if (item.kind === 'text') {
        if (typeof item.text !== 'string') throw new RecipeError(`El texto ${i + 1} debe incluir la propiedad «text».`);
        const fontSize = optNum(item.fontSize, Math.max(16, Math.round(unit / 4)), 'fontSize', 6, 500);
        const textWidth = optNum(item.width, unit * 2, 'width', 20, MAX_CANVAS_SIDE);
        const fontFamily = typeof item.fontFamily === 'string' && item.fontFamily.trim() ? item.fontFamily.trim().slice(0, 80) : 'Arial';
        const textAlign = (typeof item.textAlign === 'string' && TEXT_ALIGNS.has(item.textAlign) ? item.textAlign : 'center') as 'left' | 'center' | 'right';
        const tb = new Textbox(item.text.slice(0, 10_000), {
          left: x, top: y, width: textWidth, fontSize, fontFamily,
          fill: parseColor(item.fill, DEFAULT_STROKE, 'color de texto'),
          fontWeight: item.bold ? 'bold' : 'normal',
          fontStyle: item.italic ? 'italic' : 'normal',
          underline: item.underline === true,
          textAlign,
        });
        canvas.add(register(tb, id, item, `Texto ${i + 1}`));
      } else if (item.kind === 'shape') {
        const def = SHAPES.find((s) => s.kind === item.shape) as ShapeDef | undefined;
        if (!def) throw new RecipeError(`La forma «${String(item.shape)}» no existe.`);
        const w = optNum(item.width, unit, 'width', 4, MAX_CANVAS_SIDE);
        const h = optNum(item.height, def.kind === 'roundRect' ? w * 0.7 : w, 'height', 4, MAX_CANVAS_SIDE);
        const strokeWidth = optNum(item.strokeWidth, def.kind === 'line' || def.open ? 4 : 2, 'strokeWidth', 0, 200);
        const stroke = item.stroke === null ? null : parseColor(item.stroke, DEFAULT_STROKE, 'trazo');
        const lineStyle = typeof item.lineStyle === 'string' && LINE_STYLES.has(item.lineStyle as LineStyle) ? (item.lineStyle as LineStyle) : 'solid';
        const strokeDashArray = dashFor(lineStyle, strokeWidth) ?? undefined;
        const fill = parseFill(item.fill, def.open ? null : DEFAULT_FILL);
        const look: Partial<FabricObjectProps> = { left: x, top: y, fill, stroke, strokeWidth, strokeUniform: true, strokeDashArray };

        let shape: FabricObject;
        if (def.kind === 'rect') shape = new Rect({ ...look, width: w, height: h });
        else if (def.kind === 'roundRect') shape = new Rect({ ...look, width: w, height: h, rx: Math.min(w, h) / 8, ry: Math.min(w, h) / 8 });
        else if (def.kind === 'circle') shape = new Ellipse({ ...look, rx: Math.min(w, h) / 2, ry: Math.min(w, h) / 2 });
        else if (def.kind === 'ellipse') shape = new Ellipse({ ...look, rx: w / 2, ry: h / 2 });
        else if (def.kind === 'triangle') shape = new Triangle({ ...look, width: w, height: h });
        else if (def.kind === 'line') {
          shape = new Line([-w / 2, 0, w / 2, 0], { ...look, fill: null, strokeLineCap: 'round', strokeLineJoin: 'round' });
        } else {
          const path = new Path(def.d, {
            ...look,
            ...(def.open ? { strokeLineCap: 'round', strokeLineJoin: 'round' } : {}),
          });
          path.set({ scaleX: w / (path.width || 100), scaleY: h / (path.height || 100) });
          shape = path;
        }
        canvas.add(register(shape, id, item, def.label));

        if (typeof item.text === 'string' && item.text.length > 0 && !def.open && def.kind !== 'line') {
          const innerId = allocId();
          const fontSize = optNum(item.fontSize, Math.max(14, Math.round(Math.min(h / 5, unit / 6))), 'fontSize', 6, 500);
          const fontFamily = typeof item.fontFamily === 'string' && item.fontFamily.trim() ? item.fontFamily.trim().slice(0, 80) : 'Arial';
          const tb = new Textbox(item.text.slice(0, 10_000), {
            left: x, top: y, width: Math.max(20, shape.getScaledWidth() * 0.8), fontSize, fontFamily,
            fill: parseColor(item.textColor, DEFAULT_STROKE, 'color de texto'), textAlign: 'center', attachedTo: id,
          });
          flags.set(innerId, { visible: item.visible !== false, locked: item.locked === true });
          tb.set({ id: innerId, name: `Texto de ${shape.name ?? def.label}` });
          tb.setCoords();
          canvas.add(tb);
        }
      } else if (item.kind === 'image') {
        if (typeof item.src !== 'string' || !isSafeImageSrc(item.src)) {
          throw new RecipeError(`La imagen ${i + 1} tiene un origen no permitido.`);
        }
        let img: FabricImage;
        if (resolve || item.src.startsWith('data:')) {
          img = await FabricImage.fromURL(resolve ? await resolve(item.src) : item.src);
        } else {
          const el = document.createElement('img');
          el.src = item.src;
          img = new FabricImage(el, { width: 256, height: 256 });
        }
        img.set({ assetSrc: item.src, left: x, top: y });
        applyItemScale(img, img.width, img.height, item.width, item.height, width, height);
        canvas.add(register(img, id, item, `Imagen ${i + 1}`));
      } else if (item.kind === 'qr') {
        if (typeof item.text !== 'string') throw new RecipeError(`El código QR ${i + 1} debe incluir la propiedad «text».`);
        const size = optNum(item.size, unit, 'size', 32, 2048);
        const color = parseColor(item.color, DEFAULT_STROKE, 'color QR');
        const bg = item.background === '' || item.background === 'transparent'
          ? 'transparent'
          : parseColor(item.background, '#ffffff', 'fondo QR');
        const qr = makeQr({ text: item.text.trim(), color, background: bg }, size);
        qr.set({ left: x, top: y });
        canvas.add(register(qr, id, item, 'Código QR'));
      } else if (item.kind === 'diagram') {
        const diag = DIAGRAMS.find((d) => d.kind === item.diagram);
        if (!diag) throw new RecipeError(`El diagrama «${String(item.diagram)}» no existe.`);
        const w = optNum(item.width, width * 0.7, 'width', 40, MAX_CANVAS_SIDE);
        const h = optNum(item.height, height * 0.7, 'height', 40, MAX_CANVAS_SIDE);
        const objs = buildDiagram(diag.kind, w, h);
        const ox = x - w / 2;
        const oy = y - h / 2;
        for (const o of objs) {
          o.set({ left: o.left + ox, top: o.top + oy });
          o.setCoords();
          const objId = o.id && !usedIds.has(o.id) ? o.id : allocId();
          usedIds.add(objId);
          o.set({ id: objId });
          byId.set(objId, o);
          canvas.add(o);
        }
      } else if (item.kind === 'connector') {
        if (typeof item.from !== 'string' || typeof item.to !== 'string') {
          throw new RecipeError(`El conector ${i + 1} debe indicar «from» y «to».`);
        }
        const from = byId.get(item.from);
        const to = byId.get(item.to);
        if (!from || !to) throw new RecipeError(`El conector ${i + 1} apunta a un elemento que no existe todavía.`);
        const strokeWidth = optNum(item.strokeWidth, 3, 'strokeWidth', 1, 200);
        const stroke = parseColor(item.stroke, DEFAULT_STROKE, 'trazo del conector');
        const lineStyle = typeof item.lineStyle === 'string' && LINE_STYLES.has(item.lineStyle as LineStyle) ? (item.lineStyle as LineStyle) : 'solid';
        const conn = makeConnector(from, to, item.arrow !== false, {
          stroke, strokeWidth, strokeDashArray: dashFor(lineStyle, strokeWidth) ?? undefined,
          strokeLineCap: 'round', strokeLineJoin: 'round',
        });
        register(conn, id, item, 'Conector');
        const objects = canvas.getObjects();
        canvas.insertAt(Math.min(objects.indexOf(from), objects.indexOf(to)), conn);
      } else if (item.kind === 'svg') {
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
      } else {
        throw new RecipeError(`Tipo de elemento desconocido: «${String((item as Record<string, unknown>).kind)}».`);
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
