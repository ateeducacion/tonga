// Warns when a QR code would print too small to scan. A PDF is one A4 page with the drawing fitted
// and centred, so a code's printed size is its share of the canvas times the fitted A4 box.
import { isRecord, type Project } from '../project/schema';
import { a4Layout } from './pdf';

const PT_TO_CM = 2.54 / 72; // 1 point = 1/72 inch

/** The smallest QR code's printed width on an A4 page, in cm, or null when there is no visible QR. */
export function smallestQrPrintCm(project: Project): number | null {
  const { width: cw, height: ch } = project.canvas;
  if (cw <= 0 || ch <= 0) return null;
  const fit = a4Layout(cw, ch).box[2] / cw; // points per canvas pixel (the same on both axes)
  let smallest = Infinity;
  // A QR may sit inside one or more groups; its printed size carries each group's (uniform) scale, so
  // walk the object tree and multiply the scales down to every code. A QR group's own objects are its
  // modules, not more codes, so a code is a leaf here.
  const visit = (o: Record<string, unknown>, scale: number): void => {
    if (o.visible === false) return;
    if (typeof o.qr === 'string') {
      // `o.width` is the group's width, which a tactile mark widens; the light square under the
      // modules keeps the code's true side, mark or not (as `qrSide` does in the editor). Fall back
      // to the group width when the background square is missing.
      const bg = Array.isArray(o.objects) && isRecord(o.objects[0]) ? o.objects[0] : null;
      const codeWidth = bg && typeof bg.width === 'number' ? bg.width * Number(bg.scaleX ?? 1) : Number(o.width ?? 0);
      const side = codeWidth * Number(o.scaleX ?? 1) * scale; // the code is square; its width is its side
      if (side > 0) smallest = Math.min(smallest, side * fit * PT_TO_CM);
      return;
    }
    const { objects } = o;
    if (Array.isArray(objects)) {
      const inner = scale * Number(o.scaleX ?? 1);
      for (const child of objects) if (isRecord(child)) visit(child, inner);
    }
  };
  for (const layer of project.layers) {
    if (layer.visible === false) continue;
    visit(layer.object, 1);
  }
  return Number.isFinite(smallest) ? smallest : null;
}

/** A warning when a QR will print smaller than `minCm` on A4 (hard to scan), or null when all are big enough. */
export function pdfQrSizeWarning(project: Project, minCm = 2): string | null {
  const cm = smallestQrPrintCm(project);
  if (cm === null || cm >= minCm) return null;
  return `Al imprimir en A4, el código QR más pequeño medirá unos ${cm.toFixed(1)} cm. Por debajo de ${minCm} cm cuesta escanearlo: agranda el código o reduce el lienzo.`;
}
