import type { SearchFilters, SearchOptions } from './types.ts';

/** Reads and completes what is typed into the search field. */

/** Starts a search of the file contents instead of the commits. */
export const CODE_PREFIX = 'code:';
export const KEYWORDS = [CODE_PREFIX, 'file:', 'author:', 'since:', 'until:'] as const;
export type Keyword = (typeof KEYWORDS)[number];

const FILTER = /^(file:|author:|since:|until:)(?:"([^"]*)"?|(\S*))/i;

export interface SearchInput extends Pick<SearchOptions, 'query' | 'scope'>, SearchFilters {
  /** A date that cannot be read, as it was typed. */
  invalid?: string;
}

/** A part of the input. Everything from "code:" on is one piece. */
interface Piece {
  start: number;
  end: number;
  /** Missing for a word of the text. */
  keyword?: Keyword;
  value: string;
}

/**
 * Filters such as "file:src/" stand in front of "code:", because everything
 * after it is searched literally, or anywhere in another text.
 */
function split(input: string): Piece[] {
  const pieces: Piece[] = [];
  let hasText = false;
  for (let start = input.search(/\S/); start >= 0 && start < input.length; ) {
    const rest = input.slice(start);
    if (!hasText && rest.toLowerCase().startsWith(CODE_PREFIX)) {
      pieces.push({ start, end: input.length, keyword: CODE_PREFIX, value: rest.slice(CODE_PREFIX.length).trim() });
      break;
    }
    const filter = FILTER.exec(rest);
    const text = filter?.[0] ?? /^\S+/.exec(rest)![0];
    const end = start + text.length;
    if (filter) pieces.push({ start, end, keyword: filter[1]!.toLowerCase() as Keyword, value: (filter[2] ?? filter[3] ?? '').trim() });
    else pieces.push({ start, end, value: text });
    hasText ||= !filter;
    start = end + /^\s*/.exec(input.slice(end))![0].length;
  }
  return pieces;
}

/** Reads what was typed: "code:word" looks at file contents, anything else at message, author and id. */
export function parseInput(input: string): SearchInput {
  const result: SearchInput = { scope: 'commit', query: '' };
  const pieces = split(input);
  for (const [i, { keyword, value, start }] of pieces.entries()) {
    if (keyword === CODE_PREFIX) Object.assign(result, { scope: 'content', query: value });
    else if (keyword) addFilter(result, keyword, value);
    // The spaces stay with the word, so that the text is searched as typed.
    else result.query += input.slice(start, pieces[i + 1]?.start);
  }
  result.query = result.query.trim();
  return result;
}

/** Whether there is anything to search for. Filters alone list the commits they leave. */
export function isSearchable(input: SearchInput): boolean {
  if (input.invalid !== undefined) return false;
  return !!input.query || (input.scope === 'commit' && isLimited(input));
}

export function isLimited({ files, authors, since, until }: SearchFilters): boolean {
  return !!(files || authors) || since !== undefined || until !== undefined;
}

function addFilter(filters: SearchInput, keyword: Keyword, value: string): void {
  // Nothing was typed after the colon yet.
  if (!value) return;
  if (keyword === 'file:') (filters.files ??= []).push(value);
  else if (keyword === 'author:') (filters.authors ??= []).push(value);
  else {
    const period = parsePeriod(value);
    if (!period) filters.invalid ??= value;
    else if (keyword === 'since:') filters.since = period.start;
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

/** What fits at the caret: keywords, or authors whose name contains the text. */
export type Completion = { keywords: Keyword[] } | { author: string };

export function complete(input: string, caret: number): Completion {
  const pieces = split(input);
  const piece = pieces.find(({ start, end }) => start < caret && caret <= end);
  if (piece?.keyword === 'author:') {
    return { author: input.slice(piece.start + piece.keyword.length, caret).replace(/^"/, '').trimStart() };
  }
  if (piece?.keyword) return { keywords: [] };
  const typed = piece ? input.slice(piece.start, caret).toLowerCase() : '';
  return { keywords: unused(pieces).filter((keyword) => keyword.startsWith(typed)) };
}

/** Every keyword that can still be added. A search has one text and one period, but any number of files and authors. */
export function availableKeywords(input: string): Keyword[] {
  return unused(split(input));
}

const unused = (pieces: Piece[]) => KEYWORDS.filter((keyword) => keyword === 'file:' || keyword === 'author:' || !pieces.some((piece) => piece.keyword === keyword));

export interface Edit {
  text: string;
  caret: number;
}

/** Puts a keyword where it works, in place of the beginning of it that was typed. */
export function insertKeyword(input: string, caret: number, keyword: Keyword): Edit {
  const pieces = split(input);
  const at = pieces.findIndex(({ start, end }) => start < caret && caret <= end);
  const current = pieces[at];
  const isBeginning = !!current && !current.keyword && keyword.startsWith(input.slice(current.start, current.end).toLowerCase());
  const kept = pieces.filter((piece) => !isBeginning || piece !== current);
  const texts = (some: Piece[]) => some.map(({ start, end }) => input.slice(start, end));
  if (keyword === CODE_PREFIX) {
    // What was typed so far becomes the text to look for.
    const filters = texts(kept.filter((piece) => piece.keyword));
    const text = [...filters, keyword + texts(kept.filter((piece) => !piece.keyword)).join(' ')].join(' ');
    return { text, caret: text.length };
  }
  // Behind the piece at the caret, but always in front of "code:".
  let place = kept.filter((piece) => piece.start < caret && piece.keyword !== CODE_PREFIX).length;
  const code = kept.findIndex((piece) => piece.keyword === CODE_PREFIX);
  if (code >= 0) place = Math.min(place, code);
  const before = [...texts(kept.slice(0, place)), keyword].join(' ');
  return { text: [before, ...texts(kept.slice(place))].join(' '), caret: before.length };
}

/** Completes the author at the caret. */
export function insertAuthor(input: string, caret: number, name: string): Edit {
  const piece = split(input).find(({ start, end }) => start < caret && caret <= end);
  if (piece?.keyword !== 'author:') return { text: input, caret };
  // A quote cannot be part of a value, but a part of the name is enough.
  const value = name.split('"').reduce((longest, part) => (part.length > longest.length ? part : longest)).trim();
  const before = `${input.slice(0, piece.start)}author:${/\s/.test(value) ? `"${value}"` : value} `;
  return { text: before + input.slice(piece.end).trimStart(), caret: before.length };
}
