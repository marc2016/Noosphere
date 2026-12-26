import type { Git } from './git.ts';
import { findPresence, searchHistory } from './search.ts';
import type { Hit, SearchOptions, SideHits, SidesResult } from './types.ts';

/** Searches the commits that only one of two sides has, and counts the word in the files of both. */
export async function searchSides(git: Git, options: SearchOptions, a: string, b: string, signal?: AbortSignal): Promise<SidesResult> {
  const side = async (own: string, other: string): Promise<SideHits> => {
    const hits: Hit[] = [];
    const [presence] = await Promise.all([
      options.scope === 'content' ? findPresence(git, options, signal, own) : null,
      searchHistory(git, options, (hit) => hits.push(hit), signal, [own, `^${other}`]),
    ]);
    return { presence, hits };
  };
  const [ofA, ofB] = await Promise.all([side(a, b), side(b, a)]);
  return { a: ofA, b: ofB };
}
