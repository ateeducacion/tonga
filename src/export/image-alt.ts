// Accessible names for images in exported SVG, used by the SVG export and by the .elpx preview page
// (which embeds the same SVG). Fabric writes each object's id into its <g>, so we find each described
// image by its id — nested in a user group too, by walking into it — and give its <g> role="img" with a
// <title> that holds the description the teacher wrote, so a screen reader announces it. Images without
// a description are left exactly as they were, so an older drawing exports as before.
import type { Layer } from '../project/schema';

const xmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Every image with a description in the tree (groups included) with the id Fabric writes into its <g>. */
function imageTargets(layers: Layer[]): { id: string; altText: string }[] {
  const targets: { id: string; altText: string }[] = [];
  const collect = (o: Record<string, unknown>, fallbackId?: string): void => {
    if (typeof o.altText === 'string' && o.altText.trim()) {
      const id = typeof o.id === 'string' ? o.id : fallbackId;
      if (id) targets.push({ id, altText: o.altText });
    }
    // An image can sit inside a user group: Fabric nests its <g> (with its id) in the group's, so walk in.
    if (Array.isArray(o.objects)) {
      for (const child of o.objects) {
        if (child && typeof child === 'object') collect(child as Record<string, unknown>);
      }
    }
  };
  for (const layer of layers) collect(layer.object, layer.id);
  return targets;
}

/** Gives role="img" and a title (the description) to every described image, found by its id; leaves the rest untouched. */
export function annotateImageSvg(svg: string, layers: Layer[]): string {
  let out = svg;
  for (const { id, altText } of imageTargets(layers)) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Fabric's group opening tag: <g transform="…" id="…" …>. Match that one tag by its id.
    const open = new RegExp(`(<g\\b[^>]*\\bid="${esc}")([^>]*>)`);
    const titleId = `${id}-img-title`;
    out = out.replace(open, (_m, head: string, rest: string) =>
      `${head} role="img" aria-labelledby="${titleId}"${rest}` +
      `<title id="${titleId}">${xmlText(altText)}</title>`);
  }
  return out;
}
