import { iconOf } from '../iconTheme.ts';
import type { FileIcons } from '../types.ts';
import { h } from './dom.ts';

let theme: FileIcons | null = null;
let fonts: FontFace[] = [];

/** The icon that VS Code shows for a file of that name. Decoration only, the name stands beside it. */
export function fileIcon(path: string): HTMLElement {
  const element = h('span', { className: 'file-icon', ariaHidden: 'true' });
  element.dataset.path = path;
  draw(element);
  return element;
}

/** Changes the icons, also of the files already on display. */
export function setFileIcons(icons: FileIcons | null): void {
  theme = icons;
  for (const font of fonts) document.fonts.delete(font);
  fonts = (icons?.fonts ?? []).map(({ id, src, weight, style }) => new FontFace(familyOf(id), src, { ...(weight && { weight }), ...(style && { style }) }));
  for (const font of fonts) document.fonts.add(font);
  document.querySelectorAll<HTMLElement>('.file-icon').forEach(draw);
}

const familyOf = (font: string) => `noosphere-icons-${font}`;

function draw(element: HTMLElement): void {
  const icon = theme ? iconOf(element.dataset.path!, theme) : undefined;
  // Without a theme there is no gap either. A file without an icon keeps it, so that names stay aligned.
  element.hidden = !theme;
  element.removeAttribute('style');
  element.replaceChildren();
  if (!icon) return;
  if ('url' in icon) {
    element.append(h('img', { src: icon.url, alt: '' }));
    return;
  }
  element.textContent = icon.character;
  if (icon.font) element.style.fontFamily = `"${familyOf(icon.font)}"`;
  if (icon.color) element.style.color = icon.color;
  if (icon.size) element.style.fontSize = icon.size;
}
