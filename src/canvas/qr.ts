// QR codes: a light square (the quiet zone included) under one path with the dark modules,
// grouped so the code moves and scales as a single object. The encoded text travels in the
// group's `qr` property, the module and corner shapes in `qrModules` and `qrCorners`, and a centre
// image's source in `qrImage` and a caption's text in `qrCaption`, so the code can be regenerated
// with another link, colours or shape.
import { Circle, FabricImage, Group, Path, Rect, Textbox, type FabricObject } from 'fabric';
import { encode } from 'uqr';
import { UserError } from '../errors';

/** Light modules around the code, as the QR standard asks. */
export const QR_QUIET_ZONE = 4;
export const QR_MAX_LENGTH = 1000;
/** Each of the three position (finder) patterns is a 7 × 7 block in a corner of the matrix. */
export const FINDER = 7;
/** A centre image covers at most this share of the code's area: more and short codes (the hardest case) stop decoding. */
export const QR_MAX_IMAGE_AREA = 0.1;

/** The shape of the small modules that carry the data. */
export type QrModuleShape = 'square' | 'rounded' | 'dots';
/** The shape of the three position patterns in the corners. */
export type QrCornerShape = 'square' | 'rounded' | 'circular';
export const QR_MODULE_SHAPES: readonly QrModuleShape[] = ['square', 'rounded', 'dots'];
export const QR_CORNER_SHAPES: readonly QrCornerShape[] = ['square', 'rounded', 'circular'];

/**
 * A tactile locator mark that lets a blind person find the code by touch (ONCE Comisión Braille):
 * a continuous or dotted frame all around it, or a right angle at one corner.
 */
export type QrMark = 'none' | 'frame-solid' | 'frame-dotted' | 'angle';
export const QR_MARKS: readonly QrMark[] = ['none', 'frame-solid', 'frame-dotted', 'angle'];
/**
 * Measurements of the tactile mark in millimetres, from the Comisión Braille Española technical document
 * V 3 «Marcas táctiles para la correcta localización de los códigos QR». They are physical sizes: the
 * drawing is printed fit to A4, so the mark keeps them on paper whatever size the code has on screen.
 * `angleArm` is the length of each of the angle's two arms (the document asks for 6 mm, 5 mm at least).
 */
export const QR_MARK_MM = { gap: 2, thickness: 1.5, dotDiameter: 1.5, dotMaxGap: 2.75, angleArm: 6 } as const;

export interface QrStyle {
  text: string;
  color: string;
  /** '' or 'transparent' leaves the light modules see-through. */
  background: string;
  /** Defaults to 'square' (as before this option existed). */
  moduleShape?: QrModuleShape;
  /** Defaults to 'square'. */
  cornerShape?: QrCornerShape;
  /** A canonical image source (`asset:…` or `repositorios/…`) centred on the code, or null/absent for none. */
  image?: string | null;
  /** A legible caption shown under the code (the link or a short description); absent or '' for none. */
  caption?: string;
  /** A tactile locator mark around the code; 'none' or absent for none. */
  mark?: QrMark;
  /** The chosen error-correction level; defaults to 'M'. A centre image still forces H when the code is drawn. */
  ecc?: QrEcc;
}

/**
 * Error correction, as ISO/IEC 18004 defines it: the four Reed–Solomon levels, from L (recovers ~7 %)
 * to H (~30 %). M is the default; a centre image forces H when the code is drawn, whatever the choice.
 */
export type QrEcc = 'L' | 'M' | 'Q' | 'H';
export const QR_ECC_LEVELS: readonly QrEcc[] = ['L', 'M', 'Q', 'H'];

/** Short numbers in the path data: integers as they are, the rest to three decimals. */
function n(v: number): string {
  return Number.isInteger(v) ? String(v) : Number(v.toFixed(3)).toString();
}

/** A full module as a square. */
function square(x: number, y: number): string {
  return `M${n(x)} ${n(y)}h1v1h-1z`;
}
/** A rounded rectangle, clockwise, radius `r`. */
function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const a = `a${n(r)} ${n(r)} 0 0 1 `;
  return (
    `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${a}${n(r)} ${n(r)}` +
    `v${n(h - 2 * r)}${a}${n(-r)} ${n(r)}h${n(-(w - 2 * r))}${a}${n(-r)} ${n(-r)}` +
    `v${n(-(h - 2 * r))}${a}${n(r)} ${n(-r)}z`
  );
}
/** A circle centred on (cx, cy). */
function circle(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
}

/** A single data module at grid (x, y), already shifted into the quiet zone. */
function moduleAt(x: number, y: number, shape: QrModuleShape): string {
  if (shape === 'dots') return circle(x + 0.5, y + 0.5, 0.5);
  if (shape === 'rounded') return roundRect(x, y, 1, 1, 0.3);
  return square(x, y);
}

/**
 * One position pattern: the 7 × 7 block with its top-left corner at (x, y). Three rings nested
 * inside each other; with fill-rule evenodd the middle one is cut out, leaving the dark frame and
 * the dark centre the standard asks for.
 */
function eye(x: number, y: number, shape: QrCornerShape): string {
  if (shape === 'circular') {
    const cx = x + 3.5;
    const cy = y + 3.5;
    return circle(cx, cy, 3.5) + circle(cx, cy, 2.5) + circle(cx, cy, 1.5);
  }
  if (shape === 'rounded') {
    return roundRect(x, y, 7, 7, 2) + roundRect(x + 1, y + 1, 5, 5, 1.5) + roundRect(x + 2, y + 2, 3, 3, 1);
  }
  return `M${n(x)} ${n(y)}h7v7h-7z` + `M${n(x + 1)} ${n(y + 1)}h5v5h-5z` + `M${n(x + 2)} ${n(y + 2)}h3v3h-3z`;
}

/** Is (x, y) inside one of the three finder patterns? */
function inFinder(x: number, y: number, size: number): boolean {
  return (x < FINDER && y < FINDER) || (x >= size - FINDER && y < FINDER) || (x < FINDER && y >= size - FINDER);
}

/** The encoded matrix, or a UserError the person can read. */
function matrix(text: string, ecc: QrEcc): { data: readonly (readonly boolean[])[]; size: number } {
  if (!text.trim()) throw new UserError('Escribe el enlace o el texto del código QR.');
  if (text.length > QR_MAX_LENGTH) throw new UserError(`El texto del código QR no puede pasar de ${QR_MAX_LENGTH} caracteres.`);
  return encode(text, { ecc, border: 0 });
}

/** SVG path data for square modules, one module per unit, each row's runs merged. */
export function qrPathData(text: string, ecc: QrEcc = 'M'): { d: string; size: number } {
  const { data, size } = matrix(text, ecc);
  const runs: string[] = [];
  data.forEach((row, y) => {
    for (let x = 0; x < size; x++) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x++;
      runs.push(`M${start + QR_QUIET_ZONE} ${y + QR_QUIET_ZONE}h${x - start + 1}v1h${start - x - 1}z`);
    }
  });
  return { d: runs.join(''), size: size + 2 * QR_QUIET_ZONE };
}

/**
 * SVG path data for a shaped code: the data modules in `moduleShape`, the three position patterns
 * drawn whole in `cornerShape`. The path must be filled with fill-rule evenodd. Square data modules
 * are still merged into runs; the position patterns are always skipped there and drawn as eyes, so
 * the error correction never has to recover a deformed corner.
 */
export function qrStyledPathData(text: string, moduleShape: QrModuleShape, cornerShape: QrCornerShape, ecc: QrEcc = 'M'): { d: string; size: number } {
  const { data, size } = matrix(text, ecc);
  const Q = QR_QUIET_ZONE;
  const parts: string[] = [];
  data.forEach((row, y) => {
    for (let x = 0; x < size; x++) {
      if (!row[x] || inFinder(x, y, size)) continue;
      if (moduleShape === 'square') {
        const start = x;
        while (row[x + 1] && !inFinder(x + 1, y, size)) x++;
        parts.push(`M${start + Q} ${y + Q}h${x - start + 1}v1h${start - x - 1}z`);
      } else {
        parts.push(moduleAt(x + Q, y + Q, moduleShape));
      }
    }
  });
  const corners: readonly [number, number][] = [
    [0, 0],
    [size - FINDER, 0],
    [0, size - FINDER],
  ];
  for (const [ox, oy] of corners) {
    parts.push(eye(ox + Q, oy + Q, cornerShape));
  }
  return { d: parts.join(''), size: size + 2 * Q };
}

/**
 * The centre image: a backing square of the code's background colour with the image on top, both
 * centred on the origin. Its side is the smaller of 10 % of the code's area (QR_MAX_IMAGE_AREA) and the
 * space that keeps clear of the three position patterns, so the error correction (level H) recovers the
 * modules it hides and the corners are never covered. The 10 % cap keeps even short codes decodable: they
 * have fewer modules, so a central block costs them more, and a solid block (light or dark) is the hardest
 * case. Bigger images stop short codes scanning.
 * `size` is the drawing grid in modules (quiet zone included) and `scale` turns module units into pixels.
 */
function centrePieces(image: FabricImage, size: number, scale: number, background: string): FabricObject[] {
  const byArea = (Math.sqrt(QR_MAX_IMAGE_AREA) / 2) * size;
  const clearOfFinders = size / 2 - (QR_QUIET_ZONE + FINDER);
  const box = 2 * Math.min(byArea, clearOfFinders) * scale;
  const backing = new Rect({ width: box, height: box, fill: background || '#ffffff', strokeWidth: 0 });
  const fit = box / Math.max(image.width || box, image.height || box);
  image.set({ left: 0, top: 0, scaleX: fit, scaleY: fit });
  return [backing, image];
}

/**
 * The tactile locator mark around a code `side` px wide, centred on the origin. `pxPerMm` turns the
 * document's millimetres into pixels, so on the printed A4 the mark has its real size. It sits outside
 * the code and its quiet zone (a `gap` beyond ±side/2), so it never touches the code or its decoding.
 */
function markPieces(mark: QrMark, side: number, color: string, pxPerMm: number): FabricObject[] {
  const gap = QR_MARK_MM.gap * pxPerMm;
  if (mark === 'frame-solid') {
    const thickness = QR_MARK_MM.thickness * pxPerMm;
    // The stroke straddles the rect's edges; this box puts its inner edge a `gap` beyond the code
    // (±side/2) and its outer edge a `thickness` further out.
    const box = side + 2 * gap + thickness;
    return [new Rect({
      width: box, height: box, left: 0, top: 0, originX: 'center', originY: 'center',
      fill: 'transparent', stroke: color, strokeWidth: thickness,
    })];
  }
  if (mark === 'frame-dotted') {
    const d = QR_MARK_MM.dotDiameter * pxPerMm;
    const r = side / 2 + gap + d / 2; // dot centres: their inner edge is a gap beyond the code
    const span = 2 * r;
    const maxPitch = d + QR_MARK_MM.dotMaxGap * pxPerMm; // ≤ 2.75 mm edge-to-edge between dots
    const perSide = Math.max(2, Math.ceil(span / maxPitch) + 1);
    const step = span / (perSide - 1);
    const dots: FabricObject[] = [];
    const dot = (x: number, y: number) =>
      dots.push(new Circle({ radius: d / 2, left: x, top: y, originX: 'center', originY: 'center', fill: color, strokeWidth: 0 }));
    for (let i = 0; i < perSide; i++) { dot(-r + i * step, -r); dot(-r + i * step, r); } // top and bottom edges
    for (let i = 1; i < perSide - 1; i++) { dot(-r, -r + i * step); dot(r, -r + i * step); } // sides, corners already placed
    return dots;
  }
  if (mark === 'angle') {
    const t = QR_MARK_MM.thickness * pxPerMm;
    const L = QR_MARK_MM.angleArm * pxPerMm;
    // A right angle hugging the bottom-left corner: the inner faces of the two arms are a `gap` beyond
    // the code (±side/2), and the arms overlap in the t × t corner square. Each arm is `L` long.
    const off = side / 2 + gap; // origin → inner face of an arm
    const bar = (w: number, h: number, left: number, top: number) =>
      new Rect({ width: w, height: h, left, top, originX: 'center', originY: 'center', fill: color, strokeWidth: 0 });
    return [
      bar(L, t, -(off + t) + L / 2, off + t / 2), // horizontal arm, along the bottom edge
      bar(t, L, -off - t / 2, off + t - L / 2), // vertical arm, along the left edge
    ];
  }
  return [];
}

/**
 * A QR code `side` px wide, centred on the origin. Pass `centreImage` whenever `style.image` is set, and
 * `pxPerMm` (the document's pixels per millimetre) whenever the code may carry a tactile mark.
 */
export function makeQr(
  { text, color, background, moduleShape = 'square', cornerShape = 'square', image = null, caption = '', mark = 'none', ecc = 'M' }: QrStyle,
  side: number,
  centreImage?: FabricImage | null,
  pxPerMm?: number,
): Group {
  // A centre image hides part of the code, so it always forces H; otherwise the chosen level is used.
  const effectiveEcc: QrEcc = image ? 'H' : ecc;
  const styled = moduleShape !== 'square' || cornerShape !== 'square';
  const { d, size } = styled ? qrStyledPathData(text, moduleShape, cornerShape, effectiveEcc) : qrPathData(text, effectiveEcc);
  const scale = side / size;
  // A path sits on the centre of its own bounding box (pathOffset), not on the module grid's.
  const modules = new Path(d, { fill: color, stroke: null, strokeWidth: 0, fillRule: styled ? 'evenodd' : 'nonzero' });
  const offset = modules.pathOffset;
  modules.set({ left: (offset.x - size / 2) * scale, top: (offset.y - size / 2) * scale, scaleX: scale, scaleY: scale });
  const light = new Rect({ width: size * scale, height: size * scale, fill: background || 'transparent', strokeWidth: 0 });
  const objects: FabricObject[] = [light, modules];
  if (image && centreImage) objects.push(...centrePieces(centreImage, size, scale, background));
  // The caption sits under the code, outside the quiet zone, as wide as the code so it never widens
  // the group (long links wrap); the quiet zone keeps it clear of the modules.
  if (caption) {
    const pad = Math.max(6, side * 0.03);
    // splitByGrapheme wraps a long link that has no spaces, so it never overflows the fixed width and
    // widens the group; strokeWidth 0 keeps the text's bounds to its glyphs, like the other objects.
    const label = new Textbox(caption, {
      width: side,
      fontSize: Math.max(12, side * 0.055),
      fill: color,
      textAlign: 'center',
      splitByGrapheme: true,
      strokeWidth: 0,
    });
    label.set({ left: 0, top: side / 2 + pad + label.height / 2 });
    objects.push(label);
  }
  if (mark !== 'none' && pxPerMm) objects.push(...markPieces(mark, side, color, pxPerMm));
  const group = new Group(objects);
  group.set({
    qr: text, qrModules: moduleShape, qrCorners: cornerShape,
    qrImage: image ?? undefined, qrCaption: caption || undefined, qrMark: mark !== 'none' ? mark : undefined,
    // Store the chosen level, not the effective one, so removing a centre image restores it; 'M' (the
    // default) is left out so codes that never touch the level serialize exactly as before.
    qrEcc: ecc !== 'M' ? ecc : undefined,
  });
  return group;
}

/** The text, colours and shapes of a QR group, or null for any other object. */
export function readQr(o: unknown): QrStyle | null {
  if (!(o instanceof Group) || typeof o.qr !== 'string') return null;
  const [light, modules] = o.getObjects() as [Rect, Path];
  const g = o as Group & { qrModules?: QrModuleShape; qrCorners?: QrCornerShape; qrImage?: string; qrCaption?: string; qrMark?: QrMark; qrEcc?: QrEcc };
  return {
    text: o.qr,
    color: String(modules.fill),
    background: String(light.fill),
    moduleShape: g.qrModules ?? 'square',
    cornerShape: g.qrCorners ?? 'square',
    image: g.qrImage ?? null,
    caption: g.qrCaption,
    mark: g.qrMark ?? 'none',
    ecc: g.qrEcc ?? 'M',
  };
}

/**
 * The code's side in px: the light square under the modules, which keeps the true size whatever
 * tactile mark surrounds it. Regenerating from the group's own `width` would fold a frame's extra
 * width into the next code and grow it on every edit.
 */
export function qrSide(o: Group): number {
  const [light] = o.getObjects() as [Rect];
  return light.width;
}

/** Accessible text for a QR code: a short name and a longer description of where it leads, for screen readers. */
export function qrAltText({ text, caption }: Pick<QrStyle, 'text' | 'caption'>): { label: string; desc: string } {
  return {
    label: caption ? `Código QR: ${caption}` : 'Código QR',
    desc: `Enlace o texto codificado: ${text}`,
  };
}
