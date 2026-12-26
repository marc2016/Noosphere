import type { SearchFilters, SearchOptions } from './types.ts';

/** Matches the searched word the way git is asked to look for it. */
export function matcher({ query, matchCase, wholeWord }: SearchOptions): RegExp {
  if (!query) return /(?!)/g;
  let source = query.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  if (wholeWord) source = `(?<![\\p{L}\\p{N}_])${source}(?![\\p{L}\\p{N}_])`;
  return new RegExp(source, matchCase ? 'gu' : 'giu');
}

/** Starts a search of the file contents instead of the commits. */
export const CODE_PREFIX = 'code:';

const FILTER = /^(file|author|since|until):(?:"([^"]*)"?|(\S*))/i;

export interface SearchInput extends Pick<SearchOptions, 'query' | 'scope'>, SearchFilters {
  /** A date that cannot be read, as it was typed. */
  invalid?: string;
}

/**
 * Reads what was typed. "code:word" looks at file contents, anything else at
 * message, author and id. Filters such as "file:src/" stand in front of
 * "code:", because everything after it is searched literally, or anywhere in
 * another text.
 */
export function parseInput(input: string): SearchInput {
  const filters: SearchFilters & Pick<SearchInput, 'invalid'> = {};
  const words: string[] = [];
  let rest = input.trim();
  while (rest) {
    if (!words.length && rest.toLowerCase().startsWith(CODE_PREFIX)) {
      return { scope: 'content', query: rest.slice(CODE_PREFIX.length).trim(), ...filters };
    }
    const filter = FILTER.exec(rest);
    if (filter) addFilter(filters, filter[1]!.toLowerCase(), (filter[2] ?? filter[3] ?? '').trim());
    // The spaces stay with the word, so that the text is searched as typed.
    const piece = filter?.[0] ?? /^\S+\s*/.exec(rest)![0];
    if (!filter) words.push(piece);
    rest = rest.slice(piece.length).trimStart();
  }
  return { scope: 'commit', query: words.join('').trim(), ...filters };
}

/** Whether there is anything to search for. Filters alone list the commits they leave. */
export function isSearchable({ query, scope, files, authors, since, until, invalid }: SearchInput): boolean {
  if (invalid !== undefined) return false;
  return !!query || (scope === 'commit' && !!(files || authors || since !== undefined || until !== undefined));
}

function addFilter(filters: SearchFilters & Pick<SearchInput, 'invalid'>, key: string, value: string): void {
  // Nothing was typed after the colon yet.
  if (!value) return;
  if (key === 'file') (filters.files ??= []).push(value);
  else if (key === 'author') (filters.authors ??= []).push(value);
  else {
    const period = parsePeriod(value);
    if (!period) filters.invalid ??= value;
    else if (key === 'since') filters.since = period.start;
    else filters.until = period.end;
  }
}

/** Start and end of a year, a month or a day in local time, such as 2026, 2026-01 or 2026-01-31. */
function parsePeriod(text: string): { start: number; end: number } | undefined {
  const match = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(text);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2] ?? 1) - 1;
  const day = Number(match[3] ?? 1);
  const start = new Date(year, month, day);
  // Dates that do not exist, such as February 30, run over into the next month.
  if (start.getFullYear() !== year || start.getMonth() !== month || start.getDate() !== day) return undefined;
  const end = match[3] ? new Date(year, month, day + 1) : match[2] ? new Date(year, month + 1, 1) : new Date(year + 1, 0, 1);
  return { start: start.getTime() / 1000, end: end.getTime() / 1000 };
}
