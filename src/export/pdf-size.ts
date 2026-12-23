// Warns when a QR code would print too small to scan. A PDF is one A4 page with the drawing fitted
// and centred, so a code's printed size is its share of the canvas times the fitted A4 box.
import type { Project } from '../project/schema';
import { a4Layout } from './pdf';

const PT_TO_CM = 2.54 / 72; // 1 point = 1/72 inch

/** The smallest QR code's printed width on an A4 page, in cm, or null when there is no visible QR. */
export function smallestQrPrintCm(project: Project): number | null {
  const { width: cw, height: ch } = project.canvas;
  if (cw <= 0 || ch <= 0) return null;
  const fit = a4Layout(cw, ch).box[2] / cw; // points per canvas pixel (the same on both axes)
  let smallest = Infinity;
  for (const layer of project.layers) {
    if (layer.visible === false) continue;
    const o = layer.object;
    if (typeof o.qr !== 'string') continue;
    const side = Number(o.width ?? 0) * Number(o.scaleX ?? 1); // the code is square; its width is its side
    if (side > 0) smallest = Math.min(smallest, side * fit * PT_TO_CM);
  }
  return Number.isFinite(smallest) ? smallest : null;
}

/** A warning when a QR will print smaller than `minCm` on A4 (hard to scan), or null when all are big enough. */
export function pdfQrSizeWarning(project: Project, minCm = 2): string | null {
  const cm = smallestQrPrintCm(project);
  if (cm === null || cm >= minCm) return null;
  return `Al imprimir en A4, el código QR más pequeño medirá unos ${cm.toFixed(1)} cm. Por debajo de ${minCm} cm cuesta escanearlo: agranda el código o reduce el lienzo.`;
}
