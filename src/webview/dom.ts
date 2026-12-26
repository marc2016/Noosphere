import type { Strings } from '../strings.ts';

export const S = JSON.parse(document.getElementById('strings')!.textContent!) as Strings;

/** Fills {0}, {1}… in a translated text. */
export const format = (text: string, ...values: (string | number)[]) =>
  text.replace(/\{(\d)\}/g, (_, i: string) => {
    const value = values[Number(i)] ?? '';
    return typeof value === 'number' ? value.toLocaleString(document.documentElement.lang) : value;
  });

type Child = Node | string | false | null | undefined;
type Props<K extends keyof HTMLElementTagNameMap> = Partial<Omit<HTMLElementTagNameMap[K], 'style' | 'dataset'>>;

/** Creates an element; text is always inserted as text, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props<K> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((child): child is Node | string => child !== false && child != null));
  return element;
}

const SVG = 'http://www.w3.org/2000/svg';

/** An icon from a path drawn on a grid of 16 by 16. */
export function icon(path: string): Element {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}

const dayFormat = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium' });
const timeFormat = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'full', timeStyle: 'short' });
const minuteFormat = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
export const minute = (seconds: number) => minuteFormat.format(seconds * 1000);
export const day = (seconds: number) => dayFormat.format(seconds * 1000);
export const dayAndTime = (seconds: number) => timeFormat.format(seconds * 1000);

/** The text with every match of the pattern wrapped in <mark>. */
export function highlight(text: string, pattern: RegExp): Child[] {
  const parts: Child[] = [];
  let end = 0;
  for (const match of text.matchAll(pattern)) {
    parts.push(text.slice(end, match.index), h('mark', {}, match[0]));
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return parts;
}
