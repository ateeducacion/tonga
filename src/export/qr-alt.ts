// Accessible names for QR codes in exported SVG, used by the SVG export and by the .elpx preview page
// (which embeds the same SVG). Fabric writes each object's id into its <g>, so we find each QR by its
// id — nested in a user group too, by walking into it — and give it role="img" with a <title> and
// <desc>, so a screen reader announces what the code is and where it leads. A QR with a centre image is
// ungrouped for .elpx, so there it keeps no group to annotate; the SVG export keeps every QR grouped.
import { qrAltText } from '../canvas/qr';
import type { Layer } from '../project/schema';

const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every QR in the tree (groups included) with the id Fabric writes into its <g>. */
function qrTargets(layers: Layer[]): { id: string; text: string; caption?: string }[] {
  const targets: { id: string; text: string; caption?: string }[] = [];
  const collect = (o: Record<string, unknown>, fallbackId?: string): void => {
    if (typeof o.qr === 'string') {
      const id = typeof o.id === 'string' ? o.id : fallbackId;
      if (id) targets.push({ id, text: o.qr, caption: typeof o.qrCaption === 'string' ? o.qrCaption : undefined });
    }
    // A QR can sit inside a user group: Fabric nests its <g> (with its id) in the group's, so walk in.
    if (Array.isArray(o.objects)) {
      for (const child of o.objects) {
        if (child && typeof child === 'object') collect(child as Record<string, unknown>);
      }
    }
  };
  for (const layer of layers) collect(layer.object, layer.id);
  return targets;
}

/** Adds a title and description to every QR found by its id; leaves the rest untouched. */
export function annotateQrSvg(svg: string, layers: Layer[]): string {
  let out = svg;
  for (const { id, text, caption } of qrTargets(layers)) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Fabric's group opening tag: <g transform="…" id="…" …>. Match that one tag by its id.
    const open = new RegExp(`(<g\\b[^>]*\\bid="${esc}")([^>]*>)`);
    const { label, desc } = qrAltText({ text, caption });
    const titleId = `${id}-qr-title`;
    const descId = `${id}-qr-desc`;
    out = out.replace(open, (_m, head: string, rest: string) =>
      `${head} role="img" aria-labelledby="${titleId}" aria-describedby="${descId}"${rest}` +
      `<title id="${titleId}">${xmlText(label)}</title><desc id="${descId}">${xmlText(desc)}</desc>`);
  }
  return out;
}
