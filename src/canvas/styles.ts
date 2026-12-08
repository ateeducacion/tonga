// Shared visual styles, gradients, dash patterns and object factories used by Editor and recipe compilation.
import {
  Ellipse, Gradient, Line, Path, Rect, Textbox, Triangle,
  type FabricObject, type FabricObjectProps,
} from 'fabric';
import type { LayerType } from '../project/schema';
import { SHAPES, type ShapeDef, type ShapeKind } from './shapes';

export const DEFAULT_FILL = '#f28c28';
export const DEFAULT_STROKE = '#1f2937';

export type LineStyle = 'solid' | 'dashed' | 'dotted';

/** Dashes and dots grow with the stroke, so they keep their look at any width. */
export function dashFor(style: LineStyle, width: number): number[] | null {
  const w = Math.max(1, width);
  if (style === 'dashed') return [w * 4, w * 2];
  return style === 'dotted' ? [0, w * 2.5] : null;
}

export function lineStyleOf(o: FabricObject): LineStyle {
  const dash = o.strokeDashArray;
  if (!dash?.length) return 'solid';
  return dash[0] === 0 ? 'dotted' : 'dashed';
}

export type GradientDirection = 'horizontal' | 'vertical' | 'diagonal';

/** A two-colour linear gradient across the object's box. */
export interface GradientFill {
  from: string;
  to: string;
  direction: GradientDirection;
}

const GRADIENT_COORDS: Record<GradientDirection, { x1: number; y1: number; x2: number; y2: number }> = {
  horizontal: { x1: 0, y1: 0, x2: 1, y2: 0 },
  vertical: { x1: 0, y1: 0, x2: 0, y2: 1 },
  diagonal: { x1: 0, y1: 0, x2: 1, y2: 1 },
};

export function makeGradient(g: GradientFill): Gradient<'linear'> {
  return new Gradient({
    type: 'linear', gradientUnits: 'percentage', coords: GRADIENT_COORDS[g.direction],
    colorStops: [{ offset: 0, color: g.from }, { offset: 1, color: g.to }],
  });
}

export function readGradient(fill: unknown): GradientFill | null {
  if (!(fill instanceof Gradient) || fill.type !== 'linear' || fill.colorStops.length < 2) return null;
  const { x1, y1, x2, y2 } = fill.coords;
  const direction: GradientDirection = x1 === x2 ? 'vertical' : y1 === y2 ? 'horizontal' : 'diagonal';
  const stops = [...fill.colorStops].sort((a, b) => a.offset - b.offset);
  return { from: (stops[0] as { color: string }).color, to: (stops[stops.length - 1] as { color: string }).color, direction };
}

/** A simple drop shadow, in canvas pixels. */
export interface ShadowStyle {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_SHADOW: ShadowStyle = { color: '#1f2937', blur: 12, offsetX: 4, offsetY: 6 };

/** The pencil: colour, width, and freehand or straight lines. */
export interface DrawStyle {
  color: string;
  width: number;
  straight: boolean;
}

export function isOpenShape(kind: ShapeKind): boolean {
  const def = SHAPES.find((x) => x.kind === kind) as ShapeDef | undefined;
  return kind === 'line' || def?.open === true;
}

export function defaultShapeDimensions(kind: ShapeKind, unit: number): { width: number; height: number } {
  if (kind === 'roundRect') return { width: unit, height: unit * 0.7 };
  if (kind === 'ellipse') return { width: unit, height: unit * (2 / 3) };
  return { width: unit, height: unit };
}

/** Builds a Tonga text object with classroom defaults, overridden by `props`. */
export function makeText(text: string, unit: number, props: ConstructorParameters<typeof Textbox>[1] = {}): Textbox {
  const fontSize = Math.max(16, Math.round(unit / 4));
  return new Textbox(text, {
    width: unit * 2,
    fontSize,
    fontFamily: 'Arial',
    fill: DEFAULT_STROKE,
    textAlign: 'center',
    ...props,
  });
}

/** Builds one of Tonga's predefined shapes at `(width, height)` with uniform defaults. */
export function makeShape(
  kind: ShapeKind,
  width: number,
  height: number,
  props: Partial<FabricObjectProps> = {},
): { object: FabricObject; type: LayerType; label: string; open: boolean } {
  const def = SHAPES.find((x) => x.kind === kind) as ShapeDef;
  const open = def.open === true;
  const base: Partial<FabricObjectProps> = kind === 'line' || open
    ? { stroke: DEFAULT_STROKE, strokeWidth: 4, strokeUniform: true, strokeLineCap: 'round', strokeLineJoin: 'round', ...props, fill: null }
    : { fill: DEFAULT_FILL, stroke: DEFAULT_STROKE, strokeWidth: 2, strokeUniform: true, ...props };

  let object: FabricObject;
  let type: LayerType;
  if (kind === 'rect') {
    object = new Rect({ width, height, ...base });
    type = 'rect';
  } else if (kind === 'roundRect') {
    const r = Math.max(width, height) / 8;
    object = new Rect({ width, height, rx: r, ry: r, ...base });
    type = 'rect';
  } else if (kind === 'ellipse' || kind === 'circle') {
    const ry = kind === 'circle' ? Math.min(width, height) / 2 : height / 2;
    const rx = kind === 'circle' ? ry : width / 2;
    object = new Ellipse({ rx, ry, ...base });
    type = 'ellipse';
  } else if (kind === 'triangle') {
    object = new Triangle({ width, height, ...base });
    type = 'triangle';
  } else if (kind === 'line') {
    object = new Line([-width / 2, 0, width / 2, 0], base);
    type = 'line';
  } else {
    // Shapes in SHAPES are defined on a 100x100 viewBox; reset left/top unless explicitly supplied.
    object = new Path(def.d, { left: 0, top: 0, ...base, scaleX: width / 100, scaleY: height / 100 });
    type = 'path';
  }
  return { object, type, label: def.label, open };
}
