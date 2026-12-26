import type { RecentSearch } from './types.ts';

const MAX_RECENT = 10;

/** Puts a search on top of the list. The same text is kept once, with the options used last. */
export function remember(searches: RecentSearch[], search: RecentSearch): RecentSearch[] {
  return [search, ...forget(searches, search.text)].slice(0, MAX_RECENT);
}

export function forget(searches: RecentSearch[], text: string): RecentSearch[] {
  return searches.filter((search) => search.text !== text);
}
