// Accessible names for QR codes in exported SVG, used by the SVG export and by the .elpx preview page
// (which embeds the same SVG). Fabric writes each object's id into its <g>, so we find each QR group by
// its layer id and give it role="img" with a <title> and <desc>, so a screen reader announces what the
// code is and where it leads. A QR with a centre image is ungrouped for .elpx, so there it keeps no
// group to annotate; the SVG export keeps every QR grouped.
import { qrAltText } from '../canvas/qr';
import type { Layer } from '../project/schema';

const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Adds a title and description to every QR group found by its layer id; leaves the rest untouched. */
export function annotateQrSvg(svg: string, layers: Layer[]): string {
  let out = svg;
  for (const layer of layers) {
    const o = layer.object;
    if (typeof o.qr !== 'string') continue;
    const id = typeof o.id === 'string' ? o.id : layer.id;
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Fabric's group opening tag: <g transform="…" id="…" …>. Match that one tag by its id.
    const open = new RegExp(`(<g\\b[^>]*\\bid="${esc}")([^>]*>)`);
    const { label, desc } = qrAltText({ text: o.qr, caption: typeof o.qrCaption === 'string' ? o.qrCaption : undefined });
    const titleId = `${id}-qr-title`;
    const descId = `${id}-qr-desc`;
    out = out.replace(open, (_m, head: string, rest: string) =>
      `${head} role="img" aria-labelledby="${titleId}" aria-describedby="${descId}"${rest}` +
      `<title id="${titleId}">${xmlText(label)}</title><desc id="${descId}">${xmlText(desc)}</desc>`);
  }
  return out;
}
