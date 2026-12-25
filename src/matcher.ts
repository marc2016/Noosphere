import type { SearchOptions } from './types.ts';

/** Matches the searched word the way git is asked to look for it. */
export function matcher({ query, matchCase, wholeWord }: SearchOptions): RegExp {
  let source = query.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])${source}(?![\\p{L}\\p{N}_])`;
  return new RegExp(source, matchCase ? 'gu' : 'giu');
}

/** Starts a search of the file contents instead of the commits. */
export const CODE_PREFIX = 'code:';

/** Reads what was typed: "code:word" looks at file contents, anything else at message, author and id. */
export function parseInput(input: string): Pick<SearchOptions, 'query' | 'scope'> {
  const text = input.trimStart();
  if (!text.toLowerCase().startsWith(CODE_PREFIX)) return { scope: 'commit', query: input.trim() };
  return { scope: 'content', query: text.slice(CODE_PREFIX.length).trim() };
}
