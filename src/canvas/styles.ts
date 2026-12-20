// The look of Tonga's objects (colours, dashes, gradients, shadows) and the factories that build a
// shape or a text with it. No editor state: whatever builds objects for a document can use them.
import { Ellipse, type FabricObject, type FabricObjectProps, Gradient, Line, Path, Rect, Textbox, type TextboxProps, Triangle } from 'fabric';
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

/** A text box with Tonga's defaults. `unit` is the size new objects are measured by (a quarter of the canvas). */
export function makeText(text: string, unit: number, props: Partial<TextboxProps> = {}): Textbox {
  return new Textbox(text, {
    width: unit * 2, fontSize: Math.max(16, Math.round(unit / 4)), fontFamily: 'Arial', fill: DEFAULT_STROKE, textAlign: 'center', ...props,
  });
}

// kind is a ShapeKind, so it is always in the catalogue.
const shapeDef = (kind: ShapeKind): ShapeDef => SHAPES.find((x) => x.kind === kind) as ShapeDef;

/** Lines and open paths (a line with arrow heads, a brace) are only a stroke: they take the line look. */
export function isOpenShape(kind: ShapeKind): boolean {
  return kind === 'line' || shapeDef(kind).open === true;
}

/** The size a new shape gets on a canvas whose unit is `unit`. */
export function defaultShapeDimensions(kind: ShapeKind, unit: number): { width: number; height: number } {
  if (kind === 'roundRect') return { width: unit, height: unit * 0.7 };
  if (kind === 'ellipse') return { width: unit, height: (unit / 3) * 2 };
  return { width: unit, height: unit };
}

/** One of the shapes of the «Formas» menu at the given size, with the default look unless `props` says otherwise. */
export function makeShape(
  kind: ShapeKind,
  width: number,
  height: number,
  props: Partial<FabricObjectProps> = {},
): { object: FabricObject; type: LayerType; label: string } {
  const { label, d, open } = shapeDef(kind);
  const look: Partial<FabricObjectProps> = isOpenShape(kind)
    ? { stroke: DEFAULT_STROKE, strokeWidth: 4, strokeUniform: true, strokeLineCap: 'round', strokeLineJoin: 'round', ...props }
    : { fill: DEFAULT_FILL, stroke: DEFAULT_STROKE, strokeWidth: 2, strokeUniform: true, ...props };
  if (kind === 'rect') return { object: new Rect({ width, height, ...look }), type: 'rect', label };
  if (kind === 'roundRect') {
    const r = Math.max(width, height) / 8;
    return { object: new Rect({ width, height, rx: r, ry: r, ...look }), type: 'rect', label };
  }
  if (kind === 'ellipse') return { object: new Ellipse({ rx: width / 2, ry: height / 2, ...look }), type: 'ellipse', label };
  if (kind === 'circle') {
    const r = Math.min(width, height) / 2;
    return { object: new Ellipse({ rx: r, ry: r, ...look }), type: 'ellipse', label };
  }
  if (kind === 'triangle') return { object: new Triangle({ width, height, ...look }), type: 'triangle', label };
  if (kind === 'line') return { object: new Line([-width / 2, 0, width / 2, 0], look), type: 'line', label };
  // Closed shapes have a fill, like any other shape; open ones are only a stroke. The path data is a 100×100 box.
  return { object: new Path(d, { ...look, ...(open ? { fill: null } : {}), scaleX: width / 100, scaleY: height / 100 }), type: 'path', label };
}
