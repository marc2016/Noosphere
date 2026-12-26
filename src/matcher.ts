import type { SearchOptions } from './types.ts';

/** Matches the searched word the way git is asked to look for it. */
export function matcher({ query, matchCase, wholeWord }: SearchOptions): RegExp {
  if (!query) return /(?!)/g;
  let source = query.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])${source}(?![\\p{L}\\p{N}_])`;
  return new RegExp(source, matchCase ? 'gu' : 'giu');
}
